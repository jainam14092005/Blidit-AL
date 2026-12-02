import { fetchWithTimeoutAndRetry } from '../fetchWithRetry.ts';
import { calculateEstimatedCostUsd, getModelInfoFromCatalog } from '../providerRegistry.ts';
import {
  AIProviderAdapter,
  AIProviderError,
  AIProviderId,
  GenerateRequest,
  GenerateResponseResult,
  NormalizedMessage,
  NormalizedStreamEvent,
  NormalizedToolCall,
} from '../types.ts';

function formatOpenAIMessages(
  systemPrompt: string | undefined,
  messages: NormalizedMessage[],
): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  if (systemPrompt && systemPrompt.trim()) {
    out.push({ role: 'system', content: systemPrompt.trim() });
  }

  for (const msg of messages) {
    if (msg.role === 'tool') {
      out.push({
        role: 'tool',
        tool_call_id: msg.toolCallId || 'tool_call_0',
        content: msg.content,
      });
    } else if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      out.push({
        role: 'assistant',
        content: msg.content || null,
        tool_calls: msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments),
          },
        })),
      });
    } else {
      out.push({
        role: msg.role,
        content: msg.content,
      });
    }
  }
  return out;
}

export function createOpenAICompatibleAdapter({
  providerId,
  apiKey,
  baseUrl,
}: {
  providerId: AIProviderId;
  apiKey: string;
  baseUrl: string;
}): AIProviderAdapter {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  function getModelInformation(modelName: string) {
    return getModelInfoFromCatalog(providerId, modelName);
  }

  function buildBody(request: GenerateRequest, stream: boolean): Record<string, unknown> {
    const modelInfo = getModelInformation(request.model);
    const maxTokens = Math.min(
      request.maxTokens || modelInfo.maxOutputTokens,
      modelInfo.maxOutputTokens,
    );

    const body: Record<string, unknown> = {
      model: request.model,
      messages: formatOpenAIMessages(request.systemPrompt, request.messages),
      stream,
    };

    if (!/^o[1-9]/i.test(request.model)) {
      body.temperature = request.temperature ?? 0.7;
      body.max_tokens = maxTokens;
    } else {
      body.max_completion_tokens = maxTokens;
    }

    if (stream) {
      body.stream_options = { include_usage: true };
    }

    if (request.tools && request.tools.length > 0 && modelInfo.supportsTools) {
      body.tools = request.tools.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      }));
    }

    if (request.responseSchema && modelInfo.supportsStructuredOutput) {
      body.response_format = { type: 'json_object' };
    }

    return body;
  }

  async function generateResponse(request: GenerateRequest): Promise<GenerateResponseResult> {
    const modelInfo = getModelInformation(request.model);
    const res = await fetchWithTimeoutAndRetry({
      provider: providerId,
      url: `${cleanBase}/chat/completions`,
      timeoutMs: request.timeoutMs,
      callerSignal: request.signal,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(buildBody(request, false)),
      },
    });

    const json = await res.json();
    const choice = json?.choices?.[0];
    const content = choice?.message?.content ?? '';
    const rawToolCalls = choice?.message?.tool_calls ?? [];

    const toolCalls: NormalizedToolCall[] = rawToolCalls.map(
      (tc: { id?: string; function?: { name?: string; arguments?: string } }, idx: number) => {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        return {
          id: tc.id || `call_${idx}`,
          name: tc.function?.name || 'unknown_tool',
          arguments: parsedArgs,
        };
      },
    );

    const inputTokens =
      typeof json?.usage?.prompt_tokens === 'number' ? json.usage.prompt_tokens : null;
    const outputTokens =
      typeof json?.usage?.completion_tokens === 'number' ? json.usage.completion_tokens : null;
    const totalTokens =
      typeof json?.usage?.total_tokens === 'number'
        ? json.usage.total_tokens
        : inputTokens !== null && outputTokens !== null
          ? inputTokens + outputTokens
          : null;

    return {
      provider: providerId,
      model: request.model,
      content,
      toolCalls,
      finishReason: choice?.finish_reason || 'stop',
      usage: {
        inputTokens,
        outputTokens,
        totalTokens,
        estimatedCostUsd: calculateEstimatedCostUsd(modelInfo, inputTokens, outputTokens),
      },
    };
  }

  async function streamResponse(
    request: GenerateRequest,
    onEvent: (event: NormalizedStreamEvent) => void | Promise<void>,
  ): Promise<GenerateResponseResult> {
    const modelInfo = getModelInformation(request.model);
    if (!modelInfo.supportsStreaming) {
      const single = await generateResponse(request);
      await onEvent({ type: 'message_start', provider: providerId, model: request.model });
      if (single.content) {
        await onEvent({ type: 'text_delta', content: single.content });
      }
      await onEvent({ type: 'usage', usage: single.usage });
      await onEvent({ type: 'message_complete', ...single });
      return single;
    }

    const res = await fetchWithTimeoutAndRetry({
      provider: providerId,
      url: `${cleanBase}/chat/completions`,
      timeoutMs: request.timeoutMs,
      callerSignal: request.signal,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(buildBody(request, true)),
      },
    });

    if (!res.body) {
      throw new AIProviderError('Upstream stream body was empty.', {
        provider: providerId,
        status: 502,
        code: 'empty_stream',
      });
    }

    await onEvent({ type: 'message_start', provider: providerId, model: request.model });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    let finishReason = 'stop';
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    let totalTokens: number | null = null;
    const partialTools = new Map<number, { id: string; name: string; argsStr: string }>();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || !line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (dataStr === '[DONE]') continue;

          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(dataStr);
          } catch {
            continue;
          }

          const choices = parsed.choices as Array<Record<string, unknown>> | undefined;
          const choice = choices?.[0];
          const delta = choice?.delta as Record<string, unknown> | undefined;

          if (typeof delta?.content === 'string' && delta.content.length > 0) {
            content += delta.content;
            await onEvent({ type: 'text_delta', content: delta.content });
          }

          const deltaTools = delta?.tool_calls as Array<Record<string, unknown>> | undefined;
          if (Array.isArray(deltaTools)) {
            for (const dt of deltaTools) {
              const idx = Number(dt.index ?? 0);
              const fn = dt.function as { name?: string; arguments?: string } | undefined;
              const existing = partialTools.get(idx);
              if (!existing) {
                const id = String(dt.id || `call_${idx}`);
                const name = String(fn?.name || '');
                partialTools.set(idx, {
                  id,
                  name,
                  argsStr: fn?.arguments || '',
                });
                if (name) {
                  await onEvent({ type: 'tool_call_start', id, name });
                }
              } else {
                if (fn?.name) existing.name += fn.name;
                if (fn?.arguments) existing.argsStr += fn.arguments;
              }
            }
          }

          if (typeof choice?.finish_reason === 'string' && choice.finish_reason) {
            finishReason = choice.finish_reason;
          }

          const usage = parsed.usage as Record<string, unknown> | undefined;
          if (usage) {
            if (typeof usage.prompt_tokens === 'number') inputTokens = usage.prompt_tokens;
            if (typeof usage.completion_tokens === 'number') outputTokens = usage.completion_tokens;
            if (typeof usage.total_tokens === 'number') totalTokens = usage.total_tokens;
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    const toolCalls: NormalizedToolCall[] = [];
    for (const entry of partialTools.values()) {
      let args: Record<string, unknown> = {};
      try {
        args = entry.argsStr ? JSON.parse(entry.argsStr) : {};
      } catch {
        args = {};
      }
      toolCalls.push({ id: entry.id, name: entry.name, arguments: args });
    }

    const normalizedUsage = {
      inputTokens,
      outputTokens,
      totalTokens:
        totalTokens ??
        (inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null),
      estimatedCostUsd: calculateEstimatedCostUsd(modelInfo, inputTokens, outputTokens),
    };

    await onEvent({ type: 'usage', usage: normalizedUsage });

    const result: GenerateResponseResult = {
      provider: providerId,
      model: request.model,
      content,
      toolCalls,
      finishReason,
      usage: normalizedUsage,
    };

    await onEvent({ type: 'message_complete', ...result });
    return result;
  }

  async function generateStructuredOutput<T = Record<string, unknown>>(
    request: GenerateRequest,
  ): Promise<{ data: T; rawText: string; usage: GenerateResponseResult['usage'] }> {
    const res = await generateResponse({
      ...request,
      responseSchema: request.responseSchema || { type: 'object' },
      temperature: request.temperature ?? 0.2,
    });

    const cleaned = res.content
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    try {
      const data = JSON.parse(cleaned) as T;
      return { data, rawText: res.content, usage: res.usage };
    } catch {
      throw new AIProviderError('Model failed to produce valid JSON structured output.', {
        provider: providerId,
        status: 502,
        code: 'invalid_structured_output',
      });
    }
  }

  async function executeToolCall(
    request: GenerateRequest & {
      toolExecutor: (call: NormalizedToolCall) => Promise<Record<string, unknown>>;
    },
  ) {
    const first = await generateResponse(request);
    if (first.toolCalls.length === 0) {
      return { toolCall: null, toolResult: null, response: first };
    }

    const call = first.toolCalls[0];
    const toolResult = await request.toolExecutor(call);

    const followUp = await generateResponse({
      ...request,
      messages: [
        ...request.messages,
        {
          role: 'assistant',
          content: first.content,
          toolCalls: [call],
        },
        {
          role: 'tool',
          toolCallId: call.id,
          toolName: call.name,
          content: JSON.stringify(toolResult),
        },
      ],
    });

    return {
      toolCall: call,
      toolResult,
      response: followUp,
    };
  }

  return {
    providerId,
    getModelInformation,
    generateResponse,
    streamResponse,
    generateStructuredOutput,
    executeToolCall,
  };
}

export function createOpenAIAdapter({
  apiKey,
  baseUrl,
}: {
  apiKey: string;
  baseUrl: string;
}) {
  return createOpenAICompatibleAdapter({ providerId: 'openai', apiKey, baseUrl });
}

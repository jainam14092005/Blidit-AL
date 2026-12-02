import { fetchWithTimeoutAndRetry } from '../fetchWithRetry.ts';
import { calculateEstimatedCostUsd, getModelInfoFromCatalog } from '../providerRegistry.ts';
import {
  AIProviderAdapter,
  AIProviderError,
  GenerateRequest,
  GenerateResponseResult,
  NormalizedMessage,
  NormalizedStreamEvent,
  NormalizedToolCall,
} from '../types.ts';

function formatAnthropicMessages(messages: NormalizedMessage[]): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    if (msg.role === 'system') continue;
    if (msg.role === 'tool') {
      out.push({
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: msg.toolCallId || 'tool_0',
            content: msg.content,
          },
        ],
      });
    } else if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      const blocks: Array<Record<string, unknown>> = [];
      if (msg.content) blocks.push({ type: 'text', text: msg.content });
      for (const tc of msg.toolCalls) {
        blocks.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.name,
          input: tc.arguments,
        });
      }
      out.push({ role: 'assistant', content: blocks });
    } else {
      out.push({ role: msg.role, content: msg.content });
    }
  }
  return out;
}

export function createAnthropicAdapter({
  apiKey,
  baseUrl,
}: {
  apiKey: string;
  baseUrl: string;
}): AIProviderAdapter {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  function getModelInformation(modelName: string) {
    return getModelInfoFromCatalog('anthropic', modelName);
  }

  function buildBody(request: GenerateRequest, stream: boolean): Record<string, unknown> {
    const modelInfo = getModelInformation(request.model);
    const body: Record<string, unknown> = {
      model: request.model,
      max_tokens: Math.min(request.maxTokens || 2048, modelInfo.maxOutputTokens),
      temperature: request.temperature ?? 0.7,
      messages: formatAnthropicMessages(request.messages),
      stream,
    };

    if (request.systemPrompt && request.systemPrompt.trim()) {
      body.system = request.systemPrompt.trim();
    }

    if (request.tools && request.tools.length > 0 && modelInfo.supportsTools) {
      body.tools = request.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      }));
    }

    return body;
  }

  async function generateResponse(request: GenerateRequest): Promise<GenerateResponseResult> {
    const modelInfo = getModelInformation(request.model);
    const res = await fetchWithTimeoutAndRetry({
      provider: 'anthropic',
      url: `${cleanBase}/messages`,
      timeoutMs: request.timeoutMs,
      callerSignal: request.signal,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(buildBody(request, false)),
      },
    });

    const json = await res.json();
    const blocks = Array.isArray(json?.content) ? json.content : [];
    const textParts: string[] = [];
    const toolCalls: NormalizedToolCall[] = [];

    for (const block of blocks) {
      if (block?.type === 'text' && typeof block.text === 'string') {
        textParts.push(block.text);
      } else if (block?.type === 'tool_use') {
        toolCalls.push({
          id: String(block.id || `tool_${toolCalls.length}`),
          name: String(block.name || 'unknown_tool'),
          arguments: (block.input as Record<string, unknown>) || {},
        });
      }
    }

    const inputTokens =
      typeof json?.usage?.input_tokens === 'number' ? json.usage.input_tokens : null;
    const outputTokens =
      typeof json?.usage?.output_tokens === 'number' ? json.usage.output_tokens : null;

    return {
      provider: 'anthropic',
      model: request.model,
      content: textParts.join(''),
      toolCalls,
      finishReason: json?.stop_reason || 'end_turn',
      usage: {
        inputTokens,
        outputTokens,
        totalTokens:
          inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null,
        estimatedCostUsd: calculateEstimatedCostUsd(modelInfo, inputTokens, outputTokens),
      },
    };
  }

  async function streamResponse(
    request: GenerateRequest,
    onEvent: (event: NormalizedStreamEvent) => void | Promise<void>,
  ): Promise<GenerateResponseResult> {
    const modelInfo = getModelInformation(request.model);
    const res = await fetchWithTimeoutAndRetry({
      provider: 'anthropic',
      url: `${cleanBase}/messages`,
      timeoutMs: request.timeoutMs,
      callerSignal: request.signal,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(buildBody(request, true)),
      },
    });

    if (!res.body) {
      throw new AIProviderError('Anthropic stream body was empty.', {
        provider: 'anthropic',
        status: 502,
        code: 'empty_stream',
      });
    }

    await onEvent({ type: 'message_start', provider: 'anthropic', model: request.model });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    let finishReason = 'end_turn';
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    const toolBlocks = new Map<number, { id: string; name: string; jsonStr: string }>();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr) continue;

          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(dataStr);
          } catch {
            continue;
          }

          if (parsed.type === 'message_start') {
            const msg = parsed.message as { usage?: { input_tokens?: number } } | undefined;
            if (typeof msg?.usage?.input_tokens === 'number') {
              inputTokens = msg.usage.input_tokens;
            }
          } else if (parsed.type === 'content_block_start') {
            const idx = Number(parsed.index ?? 0);
            const block = parsed.content_block as Record<string, unknown> | undefined;
            if (block?.type === 'tool_use') {
              const id = String(block.id || `tool_${idx}`);
              const name = String(block.name || '');
              toolBlocks.set(idx, { id, name, jsonStr: '' });
              if (name) await onEvent({ type: 'tool_call_start', id, name });
            }
          } else if (parsed.type === 'content_block_delta') {
            const idx = Number(parsed.index ?? 0);
            const delta = parsed.delta as Record<string, unknown> | undefined;
            if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
              content += delta.text;
              await onEvent({ type: 'text_delta', content: delta.text });
            } else if (delta?.type === 'input_json_delta' && typeof delta.partial_json === 'string') {
              const tb = toolBlocks.get(idx);
              if (tb) tb.jsonStr += delta.partial_json;
            }
          } else if (parsed.type === 'message_delta') {
            const delta = parsed.delta as { stop_reason?: string } | undefined;
            if (delta?.stop_reason) finishReason = delta.stop_reason;
            const usage = parsed.usage as { output_tokens?: number } | undefined;
            if (typeof usage?.output_tokens === 'number') {
              outputTokens = usage.output_tokens;
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    const toolCalls: NormalizedToolCall[] = [];
    for (const tb of toolBlocks.values()) {
      let args: Record<string, unknown> = {};
      try {
        args = tb.jsonStr ? JSON.parse(tb.jsonStr) : {};
      } catch {
        args = {};
      }
      toolCalls.push({ id: tb.id, name: tb.name, arguments: args });
    }

    const usage = {
      inputTokens,
      outputTokens,
      totalTokens:
        inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null,
      estimatedCostUsd: calculateEstimatedCostUsd(modelInfo, inputTokens, outputTokens),
    };

    await onEvent({ type: 'usage', usage });

    const result: GenerateResponseResult = {
      provider: 'anthropic',
      model: request.model,
      content,
      toolCalls,
      finishReason,
      usage,
    };

    await onEvent({ type: 'message_complete', ...result });
    return result;
  }

  async function generateStructuredOutput<T = Record<string, unknown>>(
    request: GenerateRequest,
  ): Promise<{ data: T; rawText: string; usage: GenerateResponseResult['usage'] }> {
    const res = await generateResponse({
      ...request,
      systemPrompt: `${request.systemPrompt || ''}\nReturn ONLY valid JSON matching the requested schema.`.trim(),
      temperature: request.temperature ?? 0.2,
    });

    const cleaned = res.content
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    try {
      return { data: JSON.parse(cleaned) as T, rawText: res.content, usage: res.usage };
    } catch {
      throw new AIProviderError('Anthropic failed to produce valid JSON structured output.', {
        provider: 'anthropic',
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
        { role: 'assistant', content: first.content, toolCalls: [call] },
        {
          role: 'tool',
          toolCallId: call.id,
          toolName: call.name,
          content: JSON.stringify(toolResult),
        },
      ],
    });

    return { toolCall: call, toolResult, response: followUp };
  }

  return {
    providerId: 'anthropic',
    getModelInformation,
    generateResponse,
    streamResponse,
    generateStructuredOutput,
    executeToolCall,
  };
}

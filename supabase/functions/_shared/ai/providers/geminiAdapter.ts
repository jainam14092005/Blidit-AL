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

function formatGeminiContents(messages: NormalizedMessage[]): Array<Record<string, unknown>> {
  const contents: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    if (msg.role === 'system') continue;
    if (msg.role === 'tool') {
      let parsedResponse: Record<string, unknown> = { text: msg.content };
      try {
        parsedResponse = JSON.parse(msg.content);
      } catch {
        parsedResponse = { text: msg.content };
      }
      contents.push({
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: msg.toolName || 'tool',
              response: parsedResponse,
            },
          },
        ],
      });
    } else if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      const parts: Array<Record<string, unknown>> = [];
      if (msg.content) parts.push({ text: msg.content });
      for (const tc of msg.toolCalls) {
        parts.push({ functionCall: { name: tc.name, args: tc.arguments } });
      }
      contents.push({ role: 'model', parts });
    } else {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }
  }
  return contents;
}

export function createGeminiAdapter({
  apiKey,
  baseUrl,
}: {
  apiKey: string;
  baseUrl: string;
}): AIProviderAdapter {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  function getModelInformation(modelName: string) {
    return getModelInfoFromCatalog('gemini', modelName);
  }

  function buildBody(request: GenerateRequest): Record<string, unknown> {
    const modelInfo = getModelInformation(request.model);
    const body: Record<string, unknown> = {
      contents: formatGeminiContents(request.messages),
      generationConfig: {
        temperature: request.temperature ?? 0.7,
        maxOutputTokens: Math.min(request.maxTokens || 2048, modelInfo.maxOutputTokens),
        ...(request.responseSchema ? { responseMimeType: 'application/json' } : {}),
      },
    };

    if (request.systemPrompt && request.systemPrompt.trim()) {
      body.systemInstruction = { parts: [{ text: request.systemPrompt.trim() }] };
    }

    if (request.tools && request.tools.length > 0 && modelInfo.supportsTools) {
      body.tools = [
        {
          functionDeclarations: request.tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          })),
        },
      ];
    }

    return body;
  }

  async function generateResponse(request: GenerateRequest): Promise<GenerateResponseResult> {
    const modelInfo = getModelInformation(request.model);
    const res = await fetchWithTimeoutAndRetry({
      provider: 'gemini',
      url: `${cleanBase}/models/${encodeURIComponent(request.model)}:generateContent`,
      timeoutMs: request.timeoutMs,
      callerSignal: request.signal,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(buildBody(request)),
      },
    });

    const json = await res.json();
    const candidate = json?.candidates?.[0];
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];

    const textParts: string[] = [];
    const toolCalls: NormalizedToolCall[] = [];

    for (const part of parts) {
      if (typeof part?.text === 'string') {
        textParts.push(part.text);
      } else if (part?.functionCall) {
        toolCalls.push({
          id: `call_${toolCalls.length}`,
          name: String(part.functionCall.name || 'unknown_tool'),
          arguments: (part.functionCall.args as Record<string, unknown>) || {},
        });
      }
    }

    const inputTokens =
      typeof json?.usageMetadata?.promptTokenCount === 'number'
        ? json.usageMetadata.promptTokenCount
        : null;
    const outputTokens =
      typeof json?.usageMetadata?.candidatesTokenCount === 'number'
        ? json.usageMetadata.candidatesTokenCount
        : null;

    return {
      provider: 'gemini',
      model: request.model,
      content: textParts.join(''),
      toolCalls,
      finishReason: candidate?.finishReason || 'STOP',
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
      provider: 'gemini',
      url: `${cleanBase}/models/${encodeURIComponent(request.model)}:streamGenerateContent?alt=sse`,
      timeoutMs: request.timeoutMs,
      callerSignal: request.signal,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(buildBody(request)),
      },
    });

    if (!res.body) {
      throw new AIProviderError('Gemini stream body was empty.', {
        provider: 'gemini',
        status: 502,
        code: 'empty_stream',
      });
    }

    await onEvent({ type: 'message_start', provider: 'gemini', model: request.model });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    let finishReason = 'STOP';
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    const toolCalls: NormalizedToolCall[] = [];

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

          const candidates = parsed.candidates as Array<Record<string, unknown>> | undefined;
          const candidate = candidates?.[0];
          const cContent = candidate?.content as { parts?: Array<Record<string, unknown>> } | undefined;

          if (Array.isArray(cContent?.parts)) {
            for (const part of cContent.parts) {
              if (typeof part.text === 'string' && part.text.length > 0) {
                content += part.text;
                await onEvent({ type: 'text_delta', content: part.text });
              } else if (part.functionCall) {
                const fc = part.functionCall as { name?: string; args?: Record<string, unknown> };
                const tc: NormalizedToolCall = {
                  id: `call_${toolCalls.length}`,
                  name: String(fc.name || 'unknown_tool'),
                  arguments: fc.args || {},
                };
                toolCalls.push(tc);
                await onEvent({ type: 'tool_call_start', id: tc.id, name: tc.name });
              }
            }
          }

          if (typeof candidate?.finishReason === 'string' && candidate.finishReason) {
            finishReason = candidate.finishReason;
          }

          const usage = parsed.usageMetadata as Record<string, unknown> | undefined;
          if (usage) {
            if (typeof usage.promptTokenCount === 'number') inputTokens = usage.promptTokenCount;
            if (typeof usage.candidatesTokenCount === 'number') {
              outputTokens = usage.candidatesTokenCount;
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    const normalizedUsage = {
      inputTokens,
      outputTokens,
      totalTokens:
        inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null,
      estimatedCostUsd: calculateEstimatedCostUsd(modelInfo, inputTokens, outputTokens),
    };

    await onEvent({ type: 'usage', usage: normalizedUsage });

    const result: GenerateResponseResult = {
      provider: 'gemini',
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
      return { data: JSON.parse(cleaned) as T, rawText: res.content, usage: res.usage };
    } catch {
      throw new AIProviderError('Gemini failed to produce valid JSON structured output.', {
        provider: 'gemini',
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
    providerId: 'gemini',
    getModelInformation,
    generateResponse,
    streamResponse,
    generateStructuredOutput,
    executeToolCall,
  };
}

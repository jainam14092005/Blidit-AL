export type LlmProviderType = 'openai' | 'gemini';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmConfig {
  provider: LlmProviderType;
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  resolvedModel: string;
}

export interface LlmCompletionInput {
  model: string;
  messages: LlmMessage[];
  temperature: number;
  maxTokens: number;
  stream: boolean;
  signal?: AbortSignal;
}

function isGeminiModel(model?: string): boolean {
  return typeof model === 'string' && model.trim().toLowerCase().startsWith('gemini');
}

export function resolveLlmConfig(requestedModel?: string): LlmConfig | null {
  const openAiKey = (Deno.env.get('LLM_API_KEY') || Deno.env.get('OPENAI_API_KEY') || '').trim();
  const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();

  if (!openAiKey && !geminiKey) return null;

  const openAiBaseUrl = (
    Deno.env.get('LLM_BASE_URL') ||
    Deno.env.get('OPENAI_BASE_URL') ||
    'https://api.openai.com/v1'
  ).replace(/\/+$/, '');

  const geminiBaseUrl = (
    Deno.env.get('GEMINI_BASE_URL') ||
    'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/+$/, '');

  const envDefaultProvider = (Deno.env.get('DEFAULT_LLM_PROVIDER') || '').trim().toLowerCase();
  const envDefaultModel = (Deno.env.get('DEFAULT_LLM_MODEL') || '').trim();

  const wantsGemini =
    isGeminiModel(requestedModel) ||
    (!openAiKey && Boolean(geminiKey)) ||
    (!requestedModel && envDefaultProvider === 'gemini' && Boolean(geminiKey));

  if (wantsGemini && geminiKey) {
    const defaultGeminiModel = isGeminiModel(envDefaultModel)
      ? envDefaultModel
      : 'gemini-3.5-flash-lite';
    const trimmedRequested = requestedModel?.trim();
    const normalizedRequested =
      trimmedRequested === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : trimmedRequested;
    const resolvedModel = isGeminiModel(normalizedRequested)
      ? normalizedRequested!
      : defaultGeminiModel;

    return {
      provider: 'gemini',
      apiKey: geminiKey,
      baseUrl: geminiBaseUrl,
      defaultModel: defaultGeminiModel,
      resolvedModel,
    };
  }

  if (openAiKey) {
    const defaultOpenAiModel =
      envDefaultModel && !isGeminiModel(envDefaultModel) ? envDefaultModel : 'gpt-4o-mini';
    const resolvedModel =
      requestedModel && !isGeminiModel(requestedModel)
        ? requestedModel.trim()
        : defaultOpenAiModel;

    return {
      provider: 'openai',
      apiKey: openAiKey,
      baseUrl: openAiBaseUrl,
      defaultModel: defaultOpenAiModel,
      resolvedModel,
    };
  }

  return null;
}

export function resolveCorsOrigin(reqOrigin: string | null, allowedOriginEnv?: string): string {
  const raw = (allowedOriginEnv || '*').trim();
  if (raw === '*') return '*';

  const allowedList = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowedList.length === 0) return '*';
  if (reqOrigin && allowedList.includes(reqOrigin)) return reqOrigin;
  return allowedList[0];
}

export async function requestChatCompletion(config: LlmConfig, input: LlmCompletionInput): Promise<Response> {
  const targetModel = input.model || config.resolvedModel || config.defaultModel;

  if (config.provider === 'gemini') {
    const systemPrompt = input.messages
      .filter((m) => m.role === 'system' && m.content.trim().length > 0)
      .map((m) => m.content.trim())
      .join('\n\n');

    const contents = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: input.temperature,
        maxOutputTokens: input.maxTokens,
      },
    };

    if (systemPrompt) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    const action = input.stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    return await fetch(`${config.baseUrl}/models/${encodeURIComponent(targetModel)}:${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.apiKey,
      },
      body: JSON.stringify(body),
      signal: input.signal,
    });
  }

  const upstreamBody: Record<string, unknown> = {
    model: targetModel,
    messages: input.messages,
    stream: input.stream,
  };

  if (!/^o[1-9]/i.test(targetModel)) {
    upstreamBody.temperature = input.temperature;
    upstreamBody.max_tokens = input.maxTokens;
  } else {
    upstreamBody.max_completion_tokens = input.maxTokens;
  }

  if (input.stream) {
    upstreamBody.stream_options = { include_usage: true };
  }

  return await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(upstreamBody),
    signal: input.signal,
  });
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SAFE_MODEL_REGEX = /^[a-zA-Z0-9._:/-]{2,80}$/;

export const ALLOWED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gpt-4o-mini',
  'gpt-4o',
  'gpt-4.1-mini',
  'gpt-4.1',
  'o4-mini',
] as const;

export const MAX_PROMPT_LENGTH = 32000;
export const MAX_SYSTEM_PROMPT_LENGTH = 4000;

export interface ChatRequestPayload {
  workspaceId: string;
  conversationId?: string | null;
  mode: 'send' | 'regenerate';
  prompt?: string;
  assistantMessageId?: string | null;
  model: string;
  temperature: number;
  maxTokens: number;
  stream: boolean;
  systemPrompt: string;
}

export interface ValidationSuccess {
  ok: true;
  data: ChatRequestPayload;
}

export interface ValidationFailure {
  ok: false;
  error: string;
  status: number;
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function deriveConversationTitle(prompt: string): string {
  const normalized = prompt.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'New Conversation';
  if (normalized.length <= 64) return normalized;
  return `${normalized.slice(0, 61).trimEnd()}...`;
}

export function validateChatRequest(raw: unknown): ValidationSuccess | ValidationFailure {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Request body must be a JSON object.', status: 400 };
  }

  const body = raw as Record<string, unknown>;

  if (!isValidUuid(body.workspaceId)) {
    return { ok: false, error: 'A valid workspaceId UUID is required.', status: 400 };
  }

  let conversationId: string | null = null;
  if (body.conversationId !== undefined && body.conversationId !== null && body.conversationId !== '') {
    if (!isValidUuid(body.conversationId)) {
      return { ok: false, error: 'conversationId must be a valid UUID.', status: 400 };
    }
    conversationId = body.conversationId.trim();
  }

  const mode = body.mode === 'regenerate' ? 'regenerate' : 'send';

  if (mode === 'regenerate' && !conversationId) {
    return { ok: false, error: 'conversationId is required when regenerating a response.', status: 400 };
  }

  let assistantMessageId: string | null = null;
  if (
    body.assistantMessageId !== undefined &&
    body.assistantMessageId !== null &&
    body.assistantMessageId !== ''
  ) {
    if (!isValidUuid(body.assistantMessageId)) {
      return { ok: false, error: 'assistantMessageId must be a valid UUID.', status: 400 };
    }
    assistantMessageId = body.assistantMessageId.trim();
  }

  let prompt = '';
  if (mode === 'send') {
    if (typeof body.prompt !== 'string' || body.prompt.trim().length === 0) {
      return { ok: false, error: 'prompt must be a non-empty string.', status: 400 };
    }
    prompt = body.prompt.trim();
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return {
        ok: false,
        error: `prompt exceeds maximum length of ${MAX_PROMPT_LENGTH} characters.`,
        status: 400,
      };
    }
  }

  const modelRaw = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'gpt-4o-mini';
  if (!SAFE_MODEL_REGEX.test(modelRaw)) {
    return { ok: false, error: 'Invalid model identifier.', status: 400 };
  }

  let temperature = 0.7;
  if (body.temperature !== undefined && body.temperature !== null) {
    const parsedTemp = Number(body.temperature);
    if (!Number.isFinite(parsedTemp) || parsedTemp < 0 || parsedTemp > 2) {
      return { ok: false, error: 'temperature must be between 0 and 2.', status: 400 };
    }
    temperature = Math.round(parsedTemp * 100) / 100;
  }

  let maxTokens = 2048;
  if (body.maxTokens !== undefined && body.maxTokens !== null) {
    const parsedTokens = Number(body.maxTokens);
    if (!Number.isInteger(parsedTokens) || parsedTokens < 128 || parsedTokens > 16384) {
      return { ok: false, error: 'maxTokens must be an integer between 128 and 16384.', status: 400 };
    }
    maxTokens = parsedTokens;
  }

  const stream = body.stream === undefined ? true : Boolean(body.stream);

  let systemPrompt = '';
  if (body.systemPrompt !== undefined && body.systemPrompt !== null) {
    if (typeof body.systemPrompt !== 'string') {
      return { ok: false, error: 'systemPrompt must be a string.', status: 400 };
    }
    systemPrompt = body.systemPrompt.trim();
    if (systemPrompt.length > MAX_SYSTEM_PROMPT_LENGTH) {
      return {
        ok: false,
        error: `systemPrompt exceeds maximum length of ${MAX_SYSTEM_PROMPT_LENGTH} characters.`,
        status: 400,
      };
    }
  }

  return {
    ok: true,
    data: {
      workspaceId: body.workspaceId.trim(),
      conversationId,
      mode,
      prompt: mode === 'send' ? prompt : undefined,
      assistantMessageId,
      model: modelRaw,
      temperature,
      maxTokens,
      stream,
      systemPrompt,
    },
  };
}

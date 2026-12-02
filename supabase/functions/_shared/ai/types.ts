export type AIProviderId = 'openai' | 'anthropic' | 'gemini' | 'nvidia';

export interface AIModelInfo {
  provider: AIProviderId;
  modelName: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsStreaming: boolean;
  supportsTools: boolean;
  supportsStructuredOutput: boolean;
  inputCostPerMillion: number;
  outputCostPerMillion: number;
}

export interface NormalizedMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: NormalizedToolCall[];
}

export interface NormalizedToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface NormalizedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface NormalizedUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
}

export interface GenerateRequest {
  model: string;
  systemPrompt?: string;
  messages: NormalizedMessage[];
  temperature?: number;
  maxTokens?: number;
  tools?: NormalizedToolDefinition[];
  responseSchema?: Record<string, unknown>;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface GenerateResponseResult {
  provider: AIProviderId;
  model: string;
  content: string;
  toolCalls: NormalizedToolCall[];
  finishReason: string;
  usage: NormalizedUsage;
}

export type StreamEventType =
  | 'message_start'
  | 'text_delta'
  | 'tool_call_start'
  | 'tool_call_progress'
  | 'tool_call_complete'
  | 'usage'
  | 'message_complete'
  | 'error';

export interface NormalizedStreamEvent {
  type: StreamEventType;
  [key: string]: unknown;
}

export class AIProviderError extends Error {
  provider: AIProviderId;
  status: number;
  code: string;
  retryable: boolean;

  constructor(
    message: string,
    {
      provider,
      status = 502,
      code = 'provider_error',
      retryable = false,
    }: {
      provider: AIProviderId;
      status?: number;
      code?: string;
      retryable?: boolean;
    },
  ) {
    super(message);
    this.name = 'AIProviderError';
    this.provider = provider;
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface AIProviderAdapter {
  readonly providerId: AIProviderId;
  getModelInformation(modelName: string): AIModelInfo;
  generateResponse(request: GenerateRequest): Promise<GenerateResponseResult>;
  streamResponse(
    request: GenerateRequest,
    onEvent: (event: NormalizedStreamEvent) => void | Promise<void>,
  ): Promise<GenerateResponseResult>;
  generateStructuredOutput<T = Record<string, unknown>>(
    request: GenerateRequest,
  ): Promise<{ data: T; rawText: string; usage: NormalizedUsage }>;
  executeToolCall(
    request: GenerateRequest & {
      toolExecutor: (call: NormalizedToolCall) => Promise<Record<string, unknown>>;
    },
  ): Promise<{
    toolCall: NormalizedToolCall | null;
    toolResult: Record<string, unknown> | null;
    response: GenerateResponseResult;
  }>;
}

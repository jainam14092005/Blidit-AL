import { BaseAIProvider } from '../aiProvider';

export const ANTHROPIC_MODELS = [
  {
    provider: 'anthropic',
    modelName: 'claude-3-5-sonnet-latest',
    displayName: 'Claude 3.5 Sonnet',
    contextWindow: 200000,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 3.0,
    outputCostPerMillion: 15.0,
  },
  {
    provider: 'anthropic',
    modelName: 'claude-3-5-haiku-latest',
    displayName: 'Claude 3.5 Haiku',
    contextWindow: 200000,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0.8,
    outputCostPerMillion: 4.0,
  },
];

export function createAnthropicProvider({ transport, models = ANTHROPIC_MODELS } = {}) {
  return new BaseAIProvider({
    providerId: 'anthropic',
    models,
    transport,
  });
}

import { BaseAIProvider } from '../aiProvider';

export const OPENAI_MODELS = [
  {
    provider: 'openai',
    modelName: 'gpt-4o-mini',
    displayName: 'GPT-4o Mini',
    contextWindow: 128000,
    maxOutputTokens: 16384,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0.15,
    outputCostPerMillion: 0.6,
  },
  {
    provider: 'openai',
    modelName: 'gpt-4o',
    displayName: 'GPT-4o',
    contextWindow: 128000,
    maxOutputTokens: 16384,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 2.5,
    outputCostPerMillion: 10.0,
  },
  {
    provider: 'openai',
    modelName: 'gpt-4.1-mini',
    displayName: 'GPT-4.1 Mini',
    contextWindow: 1047576,
    maxOutputTokens: 32768,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0.4,
    outputCostPerMillion: 1.6,
  },
  {
    provider: 'openai',
    modelName: 'gpt-4.1',
    displayName: 'GPT-4.1',
    contextWindow: 1047576,
    maxOutputTokens: 32768,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 2.0,
    outputCostPerMillion: 8.0,
  },
  {
    provider: 'openai',
    modelName: 'o4-mini',
    displayName: 'o4-mini',
    contextWindow: 200000,
    maxOutputTokens: 100000,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 1.1,
    outputCostPerMillion: 4.4,
  },
];

export function createOpenAIProvider({ transport, models = OPENAI_MODELS } = {}) {
  return new BaseAIProvider({
    providerId: 'openai',
    models,
    transport,
  });
}

import { BaseAIProvider } from '../aiProvider';

export const GEMINI_MODELS = [
  {
    provider: 'gemini',
    modelName: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash Lite',
    contextWindow: 1048576,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0.1,
    outputCostPerMillion: 0.4,
  },
  {
    provider: 'gemini',
    modelName: 'gemini-3.5-flash',
    displayName: 'Gemini 3.5 Flash',
    contextWindow: 1048576,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0.15,
    outputCostPerMillion: 0.6,
  },
  {
    provider: 'gemini',
    modelName: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    contextWindow: 1048576,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0.15,
    outputCostPerMillion: 0.6,
  },
  {
    provider: 'gemini',
    modelName: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    contextWindow: 1048576,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 1.25,
    outputCostPerMillion: 10.0,
  },
];

export function createGeminiProvider({ transport, models = GEMINI_MODELS } = {}) {
  return new BaseAIProvider({
    providerId: 'gemini',
    models,
    transport,
  });
}

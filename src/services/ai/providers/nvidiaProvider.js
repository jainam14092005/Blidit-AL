import { BaseAIProvider } from '../aiProvider';

export const NVIDIA_MODELS = [
  {
    provider: 'nvidia',
    modelName: 'meta/llama-3.3-70b-instruct',
    displayName: 'Llama 3.3 70B (NIM)',
    contextWindow: 131072,
    maxOutputTokens: 4096,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0,
    outputCostPerMillion: 0,
  },
];

export function createNvidiaProvider({ transport, models = NVIDIA_MODELS } = {}) {
  return new BaseAIProvider({
    providerId: 'nvidia',
    models,
    transport,
  });
}

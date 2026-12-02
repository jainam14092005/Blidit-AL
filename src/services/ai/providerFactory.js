import { SUPPORTED_PROVIDERS } from './aiProvider';
import { ANTHROPIC_MODELS, createAnthropicProvider } from './providers/anthropicProvider';
import { GEMINI_MODELS, createGeminiProvider } from './providers/geminiProvider';
import { NVIDIA_MODELS, createNvidiaProvider } from './providers/nvidiaProvider';
import { OPENAI_MODELS, createOpenAIProvider } from './providers/openaiProvider';

export const ALL_DEFAULT_MODELS = [
  ...OPENAI_MODELS,
  ...ANTHROPIC_MODELS,
  ...GEMINI_MODELS,
  ...NVIDIA_MODELS,
];

export function inferProviderForModel(modelName, catalog = ALL_DEFAULT_MODELS) {
  const match = catalog.find(
    (m) => m.modelName === modelName || m.model_name === modelName,
  );
  if (match) return match.provider;
  if (typeof modelName === 'string') {
    if (modelName.startsWith('claude')) return 'anthropic';
    if (modelName.startsWith('gemini')) return 'gemini';
    if (modelName.includes('/')) return 'nvidia';
  }
  return 'openai';
}

export function createProviderAdapter(providerId, { transport, models } = {}) {
  switch (providerId) {
    case 'openai':
      return createOpenAIProvider({ transport, models });
    case 'anthropic':
      return createAnthropicProvider({ transport, models });
    case 'gemini':
      return createGeminiProvider({ transport, models });
    case 'nvidia':
      return createNvidiaProvider({ transport, models });
    default:
      throw new Error(`Unsupported AI provider: ${providerId}`);
  }
}

export function listSupportedProviders() {
  return [...SUPPORTED_PROVIDERS];
}

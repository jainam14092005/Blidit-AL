import { AIModelInfo, AIProviderAdapter, AIProviderError, AIProviderId } from './types.ts';
import { createAnthropicAdapter } from './providers/anthropicAdapter.ts';
import { createGeminiAdapter } from './providers/geminiAdapter.ts';
import { createNvidiaAdapter } from './providers/nvidiaAdapter.ts';
import { createOpenAIAdapter } from './providers/openaiAdapter.ts';

export const DEFAULT_MODEL_CATALOG: AIModelInfo[] = [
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

export function getModelInfoFromCatalog(
  provider: AIProviderId,
  modelName: string,
): AIModelInfo {
  const found = DEFAULT_MODEL_CATALOG.find(
    (m) => m.provider === provider && m.modelName === modelName,
  );
  if (found) return found;

  return {
    provider,
    modelName,
    displayName: modelName,
    contextWindow: 128000,
    maxOutputTokens: 4096,
    supportsStreaming: true,
    supportsTools: true,
    supportsStructuredOutput: true,
    inputCostPerMillion: 0,
    outputCostPerMillion: 0,
  };
}

export function calculateEstimatedCostUsd(
  modelInfo: AIModelInfo,
  inputTokens: number | null,
  outputTokens: number | null,
): number | null {
  if (inputTokens === null || outputTokens === null) return null;
  const inCost = (inputTokens / 1_000_000) * modelInfo.inputCostPerMillion;
  const outCost = (outputTokens / 1_000_000) * modelInfo.outputCostPerMillion;
  return Math.round((inCost + outCost) * 1_000_000) / 1_000_000;
}

export function resolveProviderCredentials(provider: AIProviderId): {
  apiKey: string;
  baseUrl: string;
} {
  if (provider === 'openai') {
    const apiKey = (
      Deno.env.get('OPENAI_API_KEY') ||
      Deno.env.get('LLM_API_KEY') ||
      ''
    ).trim();
    const baseUrl = (
      Deno.env.get('OPENAI_BASE_URL') ||
      Deno.env.get('LLM_BASE_URL') ||
      'https://api.openai.com/v1'
    ).replace(/\/+$/, '');
    if (!apiKey) {
      throw new AIProviderError(
        'OpenAI API credentials are not configured on the server (missing OPENAI_API_KEY).',
        { provider, status: 503, code: 'missing_api_key' },
      );
    }
    return { apiKey, baseUrl };
  }

  if (provider === 'anthropic') {
    const apiKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim();
    const baseUrl = (
      Deno.env.get('ANTHROPIC_BASE_URL') || 'https://api.anthropic.com/v1'
    ).replace(/\/+$/, '');
    if (!apiKey) {
      throw new AIProviderError(
        'Anthropic API credentials are not configured on the server (missing ANTHROPIC_API_KEY).',
        { provider, status: 503, code: 'missing_api_key' },
      );
    }
    return { apiKey, baseUrl };
  }

  if (provider === 'gemini') {
    const apiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
    const baseUrl = (
      Deno.env.get('GEMINI_BASE_URL') ||
      'https://generativelanguage.googleapis.com/v1beta'
    ).replace(/\/+$/, '');
    if (!apiKey) {
      throw new AIProviderError(
        'Google Gemini API credentials are not configured on the server (missing GEMINI_API_KEY).',
        { provider, status: 503, code: 'missing_api_key' },
      );
    }
    return { apiKey, baseUrl };
  }

  if (provider === 'nvidia') {
    const apiKey = (Deno.env.get('NVIDIA_API_KEY') || '').trim();
    const baseUrl = (
      Deno.env.get('NVIDIA_BASE_URL') || 'https://integrate.api.nvidia.com/v1'
    ).replace(/\/+$/, '');
    if (!apiKey) {
      throw new AIProviderError(
        'NVIDIA NIM API credentials are not configured on the server (missing NVIDIA_API_KEY).',
        { provider, status: 503, code: 'missing_api_key' },
      );
    }
    return { apiKey, baseUrl };
  }

  throw new AIProviderError(`Unsupported AI provider: ${provider}`, {
    provider,
    status: 400,
    code: 'unsupported_provider',
  });
}

export function createServerProviderAdapter(provider: AIProviderId): AIProviderAdapter {
  const { apiKey, baseUrl } = resolveProviderCredentials(provider);

  switch (provider) {
    case 'openai':
      return createOpenAIAdapter({ apiKey, baseUrl });
    case 'anthropic':
      return createAnthropicAdapter({ apiKey, baseUrl });
    case 'gemini':
      return createGeminiAdapter({ apiKey, baseUrl });
    case 'nvidia':
      return createNvidiaAdapter({ apiKey, baseUrl });
    default:
      throw new AIProviderError(`Unsupported provider: ${provider}`, {
        provider,
        status: 400,
        code: 'unsupported_provider',
      });
  }
}

export function inferProviderFromModel(modelName: string): AIProviderId {
  const match = DEFAULT_MODEL_CATALOG.find((m) => m.modelName === modelName);
  if (match) return match.provider;
  if (modelName.startsWith('claude')) return 'anthropic';
  if (modelName.startsWith('gemini')) return 'gemini';
  if (modelName.includes('/')) return 'nvidia';
  return 'openai';
}

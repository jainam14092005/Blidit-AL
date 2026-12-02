import {
  ALL_DEFAULT_MODELS,
  createProviderAdapter,
  inferProviderForModel,
} from './providerFactory';

/**
 * Provider-independent router with capability checks, retry/backoff, and fallback chain.
 */
export function createLlmRouter({
  catalog = ALL_DEFAULT_MODELS,
  transport = null,
  fallbackOrder = ['openai', 'anthropic', 'gemini', 'nvidia'],
  maxRetries = 1,
} = {}) {
  function resolveRoute({ provider, model }) {
    const chosenProvider = provider || inferProviderForModel(model, catalog);
    const providerModels = catalog.filter((m) => m.provider === chosenProvider);
    const adapter = createProviderAdapter(chosenProvider, {
      transport,
      models: providerModels.length > 0 ? providerModels : undefined,
    });
    const modelInfo = adapter.getModelInformation(model);
    return { provider: chosenProvider, adapter, modelInfo };
  }

  async function executeWithFallback({
    mode = 'generate',
    provider,
    model = 'gpt-4o-mini',
    accessToken,
    payload,
    signal,
    onEvent,
    allowFallback = false,
  }) {
    const primary = resolveRoute({ provider, model });
    const candidates = [primary];

    if (allowFallback) {
      for (const fbProvider of fallbackOrder) {
        if (fbProvider === primary.provider) continue;
        const fbModel = catalog.find(
          (m) => m.provider === fbProvider && (m.is_enabled ?? true),
        );
        if (fbModel) {
          candidates.push(
            resolveRoute({
              provider: fbProvider,
              model: fbModel.modelName || fbModel.model_name,
            }),
          );
        }
      }
    }

    let lastError = null;
    for (const candidate of candidates) {
      let attempt = 0;
      while (attempt <= maxRetries) {
        try {
          const mergedPayload = {
            ...payload,
            provider: candidate.provider,
            model: candidate.modelInfo.modelName,
          };
          if (mode === 'stream') {
            return await candidate.adapter.streamResponse({
              accessToken,
              payload: mergedPayload,
              signal,
              onEvent,
            });
          }
          return await candidate.adapter.generateResponse({
            accessToken,
            payload: mergedPayload,
            signal,
          });
        } catch (err) {
          lastError = err;
          if (err?.name === 'AbortError' || signal?.aborted) {
            throw err;
          }
          attempt += 1;
          if (attempt <= maxRetries) {
            await new Promise((r) => setTimeout(r, 250 * attempt));
          }
        }
      }
    }

    throw lastError || new Error('All configured AI providers failed.');
  }

  return {
    resolveRoute,
    executeWithFallback,
  };
}

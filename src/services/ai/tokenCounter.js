import { ALL_DEFAULT_MODELS } from './providerFactory';

/**
 * Estimates token count using standard ~4 chars/token heuristic for English & Markdown.
 * Used for pre-request context window budgeting (actual billing uses server provider usage).
 */
export function estimateTokens(text) {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function estimateMessagesTokens(messages = [], systemPrompt = '') {
  let total = estimateTokens(systemPrompt);
  for (const msg of messages) {
    total += 4; // message framing overhead
    total += estimateTokens(msg?.content || '');
  }
  return total;
}

/**
 * Calculates estimated USD cost from provider pricing configuration.
 * Returns null when token usage is unknown (e.g., interrupted stream).
 */
export function calculateEstimatedCost({
  provider,
  modelName,
  inputTokens,
  outputTokens,
  catalog = ALL_DEFAULT_MODELS,
}) {
  if (
    typeof inputTokens !== 'number' ||
    typeof outputTokens !== 'number' ||
    !Number.isFinite(inputTokens) ||
    !Number.isFinite(outputTokens)
  ) {
    return null;
  }

  const info = catalog.find(
    (m) =>
      (!provider || m.provider === provider) &&
      (m.modelName === modelName || m.model_name === modelName),
  );

  if (!info) return null;

  const inRate = Number(info.inputCostPerMillion ?? info.input_cost_per_million ?? 0);
  const outRate = Number(info.outputCostPerMillion ?? info.output_cost_per_million ?? 0);
  const usd = (inputTokens / 1_000_000) * inRate + (outputTokens / 1_000_000) * outRate;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

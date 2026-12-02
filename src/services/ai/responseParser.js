export const SSE_EVENT_TYPES = [
  'message_start',
  'text_delta',
  'tool_call_start',
  'tool_call_progress',
  'tool_call_complete',
  'usage',
  'message_complete',
  'error',
];

/**
 * Chunk-boundary-safe SSE parser handling arbitrary TCP/fetch chunk splits.
 * Supports both Phase 3 protocol events (`text_delta`, `tool_call_start`, etc.)
 * and Phase 1 legacy `delta`/`done` events seamlessly.
 */
export function createSseStreamParser({ onEvent } = {}) {
  let buffer = '';

  function parseRawBlock(rawEvent) {
    const emitted = [];
    const lines = rawEvent.split(/\r?\n/);

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;

      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;

      let parsed;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      // Normalize legacy Phase 1 delta/done events into Phase 3 event names if needed
      let normalized = parsed;
      if (parsed.type === 'delta') {
        normalized = { ...parsed, type: 'text_delta' };
      } else if (parsed.type === 'done') {
        normalized = { ...parsed, type: 'message_complete' };
      } else if (parsed.type === 'meta') {
        normalized = { ...parsed, type: 'message_start' };
      }

      emitted.push(normalized);
      onEvent?.(normalized);
    }

    return emitted;
  }

  function feed(chunk) {
    if (!chunk) return [];
    buffer += chunk;

    const events = [];
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      if (block.trim()) {
        events.push(...parseRawBlock(block));
      }
    }

    return events;
  }

  function flush() {
    if (!buffer.trim()) {
      buffer = '';
      return [];
    }
    const remaining = parseRawBlock(buffer);
    buffer = '';
    return remaining;
  }

  return { feed, flush };
}

export function extractJsonFromModelText(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

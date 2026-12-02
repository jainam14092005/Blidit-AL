import { supabaseConfig } from './supabase';

/**
 * Invokes the secure Supabase Edge Function `/functions/v1/chat`.
 * Supports both Server-Sent Events (SSE) streaming and JSON fallback.
 */
export async function streamChatCompletion({
  accessToken,
  payload,
  signal,
  onMeta,
  onDelta,
  onDone,
}) {
  if (!supabaseConfig.url || !supabaseConfig.anonKey) {
    throw new Error('Supabase environment variables are not configured.');
  }
  if (!accessToken) {
    throw new Error('Authentication session expired. Please sign in again.');
  }

  const endpoint = `${supabaseConfig.url.replace(/\/+$/, '')}/functions/v1/chat`;

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseConfig.anonKey,
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      `Unable to reach the chat Edge Function (${endpoint}). Verify it is deployed on Supabase and CORS/network access is available.`,
    );
  }

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error) errorMessage = errJson.error;
    } catch {
      const text = await response.text().catch(() => '');
      if (text) errorMessage = text;
    }
    throw new Error(errorMessage);
  }

  // Non-streaming JSON response
  if (contentType.includes('application/json')) {
    const data = await response.json();
    onMeta?.({
      conversationId: data.conversationId,
      title: data.title,
      userMessageId: data.userMessageId,
      assistantMessageId: data.assistantMessageId,
      model: data.model,
    });
    if (data.content) {
      onDelta?.(data.content);
    }
    onDone?.(data);
    return data;
  }

  if (!response.body) {
    throw new Error('Response stream is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalPayload = null;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';

      for (const rawEvent of events) {
        const lines = rawEvent.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          let parsed;
          try {
            parsed = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (parsed.type === 'meta') {
            onMeta?.(parsed);
          } else if (parsed.type === 'delta' && typeof parsed.content === 'string') {
            onDelta?.(parsed.content);
          } else if (parsed.type === 'done') {
            finalPayload = parsed;
            onDone?.(parsed);
          } else if (parsed.type === 'error') {
            throw new Error(parsed.error || 'Streaming generation failed.');
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return finalPayload;
}

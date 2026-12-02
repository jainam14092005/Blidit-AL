import { supabaseConfig } from '@/lib/supabase';
import { createSseStreamParser } from './responseParser';

export const SUPPORTED_PROVIDERS = ['openai', 'anthropic', 'gemini', 'nvidia'];

/**
 * Common provider-independent AI adapter interface for frontend clients.
 * All upstream LLM calls execute strictly through authenticated Supabase Edge Functions.
 */
export class BaseAIProvider {
  constructor({ providerId, models = [], transport = null }) {
    this.providerId = providerId;
    this.models = models;
    this.transport = transport;
  }

  getModelInformation(modelName) {
    const found = this.models.find((m) => m.model_name === modelName || m.modelName === modelName);
    if (found) {
      return {
        provider: this.providerId,
        modelName: found.model_name || found.modelName,
        displayName: found.display_name || found.displayName,
        contextWindow: found.context_window || found.contextWindow,
        maxOutputTokens: found.max_output_tokens || found.maxOutputTokens,
        supportsStreaming: found.supports_streaming ?? found.supportsStreaming ?? true,
        supportsTools: found.supports_tools ?? found.supportsTools ?? true,
        supportsStructuredOutput:
          found.supports_structured_output ?? found.supportsStructuredOutput ?? true,
        inputCostPerMillion: Number(found.input_cost_per_million ?? found.inputCostPerMillion ?? 0),
        outputCostPerMillion: Number(
          found.output_cost_per_million ?? found.outputCostPerMillion ?? 0,
        ),
      };
    }

    return {
      provider: this.providerId,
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

  async invokeGateway({ endpoint = 'ai-chat', accessToken, payload, signal }) {
    if (this.transport) {
      return this.transport({ endpoint, accessToken, payload, signal });
    }

    if (!supabaseConfig.url || !supabaseConfig.anonKey) {
      throw new Error('Supabase configuration is missing.');
    }
    if (!accessToken) {
      throw new Error('Authentication session expired. Please sign in again.');
    }

    const baseUrl = supabaseConfig.url.replace(/\/+$/, '');
    const response = await fetch(`${baseUrl}/functions/v1/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseConfig.anonKey,
      },
      body: JSON.stringify({
        provider: this.providerId,
        ...payload,
      }),
      signal,
    });

    if (!response.ok) {
      let msg = `AI request failed (HTTP ${response.status}).`;
      try {
        const err = await response.json();
        if (err?.error) msg = err.error;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(msg);
    }

    return response;
  }

  async generateResponse({ accessToken, payload, signal }) {
    const response = await this.invokeGateway({
      endpoint: 'ai-chat',
      accessToken,
      payload: { ...payload, stream: false },
      signal,
    });

    if (typeof response?.json === 'function') {
      return response.json();
    }
    return response;
  }

  async streamResponse({ accessToken, payload, signal, onEvent }) {
    const modelInfo = this.getModelInformation(payload.model);
    if (!modelInfo.supportsStreaming) {
      const single = await this.generateResponse({ accessToken, payload, signal });
      onEvent?.({ type: 'message_start', provider: this.providerId, model: payload.model });
      if (single?.content) {
        onEvent?.({ type: 'text_delta', content: single.content });
      }
      if (single?.usage) {
        onEvent?.({ type: 'usage', usage: single.usage });
      }
      onEvent?.({ type: 'message_complete', ...single });
      return single;
    }

    const response = await this.invokeGateway({
      endpoint: 'ai-stream',
      accessToken,
      payload: { ...payload, stream: true },
      signal,
    });

    const contentType = response.headers?.get?.('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      onEvent?.({ type: 'message_start', provider: this.providerId, model: payload.model });
      if (data.content) onEvent?.({ type: 'text_delta', content: data.content });
      if (data.usage) onEvent?.({ type: 'usage', usage: data.usage });
      onEvent?.({ type: 'message_complete', ...data });
      return data;
    }

    if (!response.body) {
      throw new Error('Streaming response body is unavailable.');
    }

    const parser = createSseStreamParser({ onEvent });
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let finalEvent = null;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunkText = decoder.decode(value, { stream: true });
        const events = parser.feed(chunkText);
        for (const ev of events) {
          if (ev.type === 'message_complete') finalEvent = ev;
          if (ev.type === 'error') {
            throw new Error(ev.error || 'AI stream error.');
          }
        }
      }
      const trailing = parser.flush();
      for (const ev of trailing) {
        if (ev.type === 'message_complete') finalEvent = ev;
      }
    } finally {
      reader.releaseLock();
    }

    return finalEvent;
  }

  async generateStructuredOutput({ accessToken, payload, schema, signal }) {
    const response = await this.invokeGateway({
      endpoint: 'ai-plan-research',
      accessToken,
      payload: { ...payload, responseSchema: schema },
      signal,
    });

    if (typeof response?.json === 'function') {
      return response.json();
    }
    return response;
  }

  async executeToolCall({ accessToken, toolName, arguments: args, workspaceId, conversationId, signal }) {
    const response = await this.invokeGateway({
      endpoint: 'ai-tool-executor',
      accessToken,
      payload: {
        workspaceId,
        conversationId,
        toolName,
        arguments: args,
      },
      signal,
    });

    if (typeof response?.json === 'function') {
      return response.json();
    }
    return response;
  }
}

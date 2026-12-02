import { AIProviderError, AIProviderId } from '../types.ts';

export interface RetryFetchOptions {
  provider: AIProviderId;
  url: string;
  init: RequestInit;
  timeoutMs?: number;
  maxRetries?: number;
  callerSignal?: AbortSignal;
}

export async function fetchWithTimeoutAndRetry({
  provider,
  url,
  init,
  timeoutMs = 45000,
  maxRetries = 2,
  callerSignal,
}: RetryFetchOptions): Promise<Response> {
  let attempt = 0;

  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);

    const onCallerAbort = () => controller.abort(callerSignal?.reason);
    if (callerSignal) {
      if (callerSignal.aborted) {
        clearTimeout(timer);
        throw new AIProviderError('Generation cancelled by client.', {
          provider,
          status: 499,
          code: 'cancelled',
          retryable: false,
        });
      }
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);

      if (response.ok) {
        return response;
      }

      const retryableStatus = response.status === 429 || response.status >= 500;
      if (retryableStatus && attempt < maxRetries) {
        attempt += 1;
        const backoffMs = Math.min(4000, 400 * 2 ** (attempt - 1));
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }

      const errBody = await response.text().catch(() => '');
      let message = `${provider} provider error (HTTP ${response.status}).`;
      try {
        const parsed = JSON.parse(errBody);
        if (parsed?.error?.message) message = parsed.error.message;
        else if (typeof parsed?.error === 'string') message = parsed.error;
        else if (parsed?.message) message = parsed.message;
      } catch {
        if (errBody) message = `${message} ${errBody.slice(0, 200)}`;
      }

      const code =
        response.status === 401 || response.status === 403
          ? 'invalid_credentials'
          : response.status === 429
            ? 'rate_limited'
            : response.status === 404
              ? 'unsupported_model'
              : 'provider_error';

      throw new AIProviderError(message, {
        provider,
        status: response.status >= 500 ? 502 : response.status,
        code,
        retryable: retryableStatus,
      });
    } catch (err) {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);

      if (err instanceof AIProviderError) {
        throw err;
      }

      if (callerSignal?.aborted) {
        throw new AIProviderError('Generation cancelled by client.', {
          provider,
          status: 499,
          code: 'cancelled',
          retryable: false,
        });
      }

      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (!isAbort && attempt < maxRetries) {
        attempt += 1;
        const backoffMs = Math.min(4000, 400 * 2 ** (attempt - 1));
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }

      throw new AIProviderError(
        isAbort
          ? `${provider} request timed out after ${timeoutMs}ms.`
          : `Network failure communicating with ${provider}.`,
        {
          provider,
          status: isAbort ? 504 : 502,
          code: isAbort ? 'timeout' : 'network_error',
          retryable: !isAbort,
        },
      );
    }
  }
}

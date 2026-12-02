import { createOpenAICompatibleAdapter } from './openaiAdapter.ts';

export function createNvidiaAdapter({
  apiKey,
  baseUrl,
}: {
  apiKey: string;
  baseUrl: string;
}) {
  return createOpenAICompatibleAdapter({
    providerId: 'nvidia',
    apiKey,
    baseUrl,
  });
}

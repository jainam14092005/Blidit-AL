import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { requestChatCompletion, resolveCorsOrigin, resolveLlmConfig } from './llmProvider.ts';
import { deriveConversationTitle, validateChatRequest } from './validation.ts';

const DEFAULT_SYSTEM_PROMPT =
  'You are BILDIT AI, a sharp, pragmatic, and reliable B2B intelligence and engineering assistant. Give clear, accurate, well-structured answers using Markdown when helpful. Never fabricate business facts, URLs, or verification claims.';

function getCorsHeaders(req: Request) {
  const origin = resolveCorsOrigin(req.headers.get('origin'), Deno.env.get('ALLOWED_ORIGIN'));

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function encodeSse(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, corsHeaders);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const baseLlmConfig = resolveLlmConfig();

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ error: 'Server configuration error: Supabase env missing.' }, 500, corsHeaders);
  }

  if (!baseLlmConfig) {
    return jsonResponse(
      {
        error:
          'LLM provider is not configured on the server (missing GEMINI_API_KEY / OPENAI_API_KEY / LLM_API_KEY).',
      },
      503,
      corsHeaders,
    );
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing or invalid Authorization header.' }, 401, corsHeaders);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return jsonResponse({ error: 'Unauthorized: invalid or expired session.' }, 401, corsHeaders);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400, corsHeaders);
  }

  const validation = validateChatRequest(rawBody);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error }, validation.status, corsHeaders);
  }

  const payload = validation.data;
  const llmConfig = resolveLlmConfig(payload.model) || baseLlmConfig;
  const targetModel = llmConfig.resolvedModel || llmConfig.defaultModel;

  // 1. Verify workspace membership (enforced by RLS as well)
  const { data: membership, error: membershipError } = await supabase
    .from('workspace_members')
    .select('id, role')
    .eq('workspace_id', payload.workspaceId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    return jsonResponse({ error: 'Forbidden: you are not a member of this workspace.' }, 403, corsHeaders);
  }

  // 2. Load or create conversation
  let conversationId = payload.conversationId;
  let conversationTitle = 'New Conversation';

  if (conversationId) {
    const { data: existingConv, error: convError } = await supabase
      .from('conversations')
      .select('id, title, workspace_id, user_id')
      .eq('id', conversationId)
      .eq('workspace_id', payload.workspaceId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (convError || !existingConv) {
      return jsonResponse({ error: 'Conversation not found in this workspace.' }, 404, corsHeaders);
    }
    conversationTitle = existingConv.title;
  } else {
    conversationTitle = deriveConversationTitle(payload.prompt || 'New Conversation');
    const { data: createdConv, error: createConvError } = await supabase
      .from('conversations')
      .insert({
        workspace_id: payload.workspaceId,
        user_id: user.id,
        title: conversationTitle,
        model: targetModel,
      })
      .select('id, title')
      .single();

    if (createConvError || !createdConv) {
      return jsonResponse({ error: 'Failed to create conversation.' }, 500, corsHeaders);
    }

    conversationId = createdConv.id;
    conversationTitle = createdConv.title;
  }

  // 3. Handle send vs regenerate message persistence
  let userMessageId: string | null = null;

  if (payload.mode === 'send' && payload.prompt) {
    const { data: insertedUserMsg, error: userMsgError } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        workspace_id: payload.workspaceId,
        user_id: user.id,
        role: 'user',
        content: payload.prompt,
        model: targetModel,
        status: 'completed',
      })
      .select('id')
      .single();

    if (userMsgError || !insertedUserMsg) {
      return jsonResponse({ error: 'Failed to save user message.' }, 500, corsHeaders);
    }

    userMessageId = insertedUserMsg.id;

    // Update default conversation title if it is still the placeholder
    if (conversationTitle === 'New Conversation') {
      const derived = deriveConversationTitle(payload.prompt);
      await supabase
        .from('conversations')
        .update({ title: derived, model: targetModel })
        .eq('id', conversationId)
        .eq('user_id', user.id);
      conversationTitle = derived;
    } else {
      await supabase
        .from('conversations')
        .update({ model: targetModel })
        .eq('id', conversationId)
        .eq('user_id', user.id);
    }
  } else if (payload.mode === 'regenerate') {
    const { data: existingMsgs, error: fetchMsgsError } = await supabase
      .from('messages')
      .select('id, role, created_at')
      .eq('conversation_id', conversationId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    if (fetchMsgsError || !existingMsgs || existingMsgs.length === 0) {
      return jsonResponse({ error: 'No messages found to regenerate.' }, 400, corsHeaders);
    }

    // Remove the target assistant message (or trailing assistant messages after the last user message)
    let deleteIds: string[] = [];
    if (payload.assistantMessageId) {
      const targetIndex = existingMsgs.findIndex(
        (m) => m.id === payload.assistantMessageId && m.role === 'assistant',
      );
      if (targetIndex >= 0) {
        deleteIds = existingMsgs.slice(targetIndex).map((m) => m.id);
      }
    } else {
      for (let i = existingMsgs.length - 1; i >= 0; i -= 1) {
        if (existingMsgs[i].role === 'assistant') {
          deleteIds.push(existingMsgs[i].id);
        } else {
          break;
        }
      }
    }

    if (deleteIds.length > 0) {
      await supabase.from('messages').delete().in('id', deleteIds).eq('user_id', user.id);
    }
  }

  // 4. Load recent conversation context
  const { data: historyRows, error: historyError } = await supabase
    .from('messages')
    .select('id, role, content, status')
    .eq('conversation_id', conversationId)
    .eq('user_id', user.id)
    .in('status', ['completed', 'stopped'])
    .order('created_at', { ascending: true })
    .limit(40);

  if (historyError) {
    return jsonResponse({ error: 'Failed to load conversation history.' }, 500, corsHeaders);
  }

  const contextMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    {
      role: 'system',
      content: payload.systemPrompt || DEFAULT_SYSTEM_PROMPT,
    },
  ];

  for (const row of historyRows || []) {
    if (row.role === 'user' || row.role === 'assistant') {
      if (row.content && row.content.trim().length > 0) {
        contextMessages.push({
          role: row.role,
          content: row.content,
        });
      }
    }
  }

  if (contextMessages.length === 1) {
    return jsonResponse({ error: 'Cannot generate response without a user prompt.' }, 400, corsHeaders);
  }

  // 5. Insert placeholder assistant message
  const { data: assistantPlaceholder, error: placeholderError } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      workspace_id: payload.workspaceId,
      user_id: user.id,
      role: 'assistant',
      content: '',
      model: targetModel,
      status: 'streaming',
    })
    .select('id, created_at')
    .single();

  if (placeholderError || !assistantPlaceholder) {
    return jsonResponse({ error: 'Failed to initialize assistant response.' }, 500, corsHeaders);
  }

  const assistantMessageId = assistantPlaceholder.id;

  // 6. Call provider-independent upstream LLM service
  const upstreamAbort = new AbortController();
  req.signal.addEventListener('abort', () => {
    upstreamAbort.abort();
  });

  let upstreamResponse: Response;
  try {
    upstreamResponse = await requestChatCompletion(llmConfig, {
      model: targetModel,
      messages: contextMessages,
      temperature: payload.temperature,
      maxTokens: payload.maxTokens,
      stream: payload.stream,
      signal: upstreamAbort.signal,
    });
  } catch (err) {
    await supabase.from('messages').delete().eq('id', assistantMessageId).eq('user_id', user.id);
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return jsonResponse(
      { error: isAbort ? 'Generation cancelled.' : 'Failed to reach LLM provider.' },
      isAbort ? 499 : 502,
      corsHeaders,
    );
  }

  if (!upstreamResponse.ok) {
    const errText = await upstreamResponse.text().catch(() => '');
    let errMessage = `LLM provider returned status ${upstreamResponse.status}.`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) {
        errMessage = parsed.error.message;
      }
    } catch {
      // ignore non-json error body
    }

    await supabase
      .from('messages')
      .update({ content: `Error: ${errMessage}`, status: 'error' })
      .eq('id', assistantMessageId)
      .eq('user_id', user.id);

    return jsonResponse({ error: errMessage }, 502, corsHeaders);
  }

  // Non-streaming path
  if (!payload.stream) {
    const json = await upstreamResponse.json();
    let content = '';
    let tokenCount: number | null = null;

    if (llmConfig.provider === 'gemini') {
      const parts = Array.isArray(json?.candidates?.[0]?.content?.parts)
        ? json.candidates[0].content.parts
        : [];
      content = parts
        .map((part: Record<string, unknown>) => (typeof part?.text === 'string' ? part.text : ''))
        .join('');
      if (typeof json?.usageMetadata?.totalTokenCount === 'number') {
        tokenCount = json.usageMetadata.totalTokenCount;
      }
    } else {
      content = json?.choices?.[0]?.message?.content ?? '';
      tokenCount = json?.usage?.total_tokens ?? null;
    }

    await supabase
      .from('messages')
      .update({
        content,
        status: 'completed',
        token_count: tokenCount,
      })
      .eq('id', assistantMessageId)
      .eq('user_id', user.id);

    return jsonResponse(
      {
        conversationId,
        title: conversationTitle,
        userMessageId,
        assistantMessageId,
        content,
        model: targetModel,
        tokenCount,
      },
      200,
      corsHeaders,
    );
  }

  // Streaming SSE path
  if (!upstreamResponse.body) {
    await supabase.from('messages').delete().eq('id', assistantMessageId).eq('user_id', user.id);
    return jsonResponse({ error: 'Upstream provider did not return a stream.' }, 502, corsHeaders);
  }

  let accumulated = '';
  let totalTokens: number | null = null;
  let finalized = false;

  async function finalizeMessage(status: 'completed' | 'stopped' | 'error', errorText?: string) {
    if (finalized) return;
    finalized = true;

    const finalContent = accumulated || (errorText ? `Error: ${errorText}` : '');
    if (!finalContent.trim() && status === 'stopped') {
      await supabase.from('messages').delete().eq('id', assistantMessageId).eq('user_id', user.id);
      return;
    }

    await supabase
      .from('messages')
      .update({
        content: finalContent,
        status,
        token_count: totalTokens,
      })
      .eq('id', assistantMessageId)
      .eq('user_id', user.id);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamResponse.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      controller.enqueue(
        encodeSse({
          type: 'meta',
          conversationId,
          title: conversationTitle,
          userMessageId,
          assistantMessageId,
          model: targetModel,
        }),
      );

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith('data:')) continue;

            const dataStr = line.slice(5).trim();
            if (dataStr === '[DONE]') {
              continue;
            }

            try {
              const parsed = JSON.parse(dataStr);
              if (llmConfig.provider === 'gemini') {
                const parts = Array.isArray(parsed?.candidates?.[0]?.content?.parts)
                  ? parsed.candidates[0].content.parts
                  : [];
                for (const part of parts) {
                  if (typeof part?.text === 'string' && part.text.length > 0) {
                    accumulated += part.text;
                    controller.enqueue(encodeSse({ type: 'delta', content: part.text }));
                  }
                }
                if (typeof parsed?.usageMetadata?.totalTokenCount === 'number') {
                  totalTokens = parsed.usageMetadata.totalTokenCount;
                }
              } else {
                const delta = parsed?.choices?.[0]?.delta?.content;
                if (typeof delta === 'string' && delta.length > 0) {
                  accumulated += delta;
                  controller.enqueue(encodeSse({ type: 'delta', content: delta }));
                }
                if (parsed?.usage?.total_tokens) {
                  totalTokens = Number(parsed.usage.total_tokens);
                }
              }
            } catch {
              // ignore malformed partial SSE line
            }
          }
        }

        await finalizeMessage('completed');
        controller.enqueue(
          encodeSse({
            type: 'done',
            conversationId,
            title: conversationTitle,
            assistantMessageId,
            content: accumulated,
            tokenCount: totalTokens,
          }),
        );
        controller.close();
      } catch (err) {
        const isAbort =
          req.signal.aborted || (err instanceof DOMException && err.name === 'AbortError');
        if (isAbort) {
          await finalizeMessage('stopped');
        } else {
          const msg = err instanceof Error ? err.message : 'Stream interrupted.';
          await finalizeMessage('error', msg);
          try {
            controller.enqueue(encodeSse({ type: 'error', error: msg }));
          } catch {
            // stream already closed
          }
        }
        try {
          controller.close();
        } catch {
          // already closed
        }
      } finally {
        reader.releaseLock();
      }
    },
    async cancel() {
      upstreamAbort.abort();
      await finalizeMessage('stopped');
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
});

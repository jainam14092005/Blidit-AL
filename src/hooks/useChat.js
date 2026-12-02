import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { streamChatCompletion } from '@/lib/chatStream';
import { supabase } from '@/lib/supabase';

function getStoredConvKey(workspaceId) {
  return `bildit_active_conv_${workspaceId}`;
}

function getStoredConversationId(workspaceId) {
  if (!workspaceId) return null;
  try {
    return localStorage.getItem(getStoredConvKey(workspaceId)) || null;
  } catch {
    return null;
  }
}

function setStoredConversationId(workspaceId, conversationId) {
  if (!workspaceId) return;
  try {
    if (conversationId) {
      localStorage.setItem(getStoredConvKey(workspaceId), conversationId);
    } else {
      localStorage.removeItem(getStoredConvKey(workspaceId));
    }
  } catch {
    // ignore storage errors
  }
}

export function useChat({
  userId,
  workspaceId,
  session,
  aiSettings,
  client = supabase,
  streamImpl = streamChatCompletion,
}) {
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationIdState] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedModel, setSelectedModel] = useState(
    aiSettings?.default_model || 'gpt-4o-mini',
  );
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState('');

  const abortControllerRef = useRef(null);
  const activeWorkspaceRef = useRef(workspaceId);
  const skipNextFetchForConvRef = useRef(null);
  const defaultModel = aiSettings?.default_model || 'gpt-4o-mini';

  useEffect(() => {
    activeWorkspaceRef.current = workspaceId;
  }, [workspaceId]);

  useEffect(() => {
    setSelectedModel(defaultModel);
  }, [defaultModel]);

  const selectConversation = useCallback(
    (conversationId) => {
      if (isStreaming) return;
      setChatError('');
      skipNextFetchForConvRef.current = null;
      setActiveConversationIdState(conversationId);
      setStoredConversationId(workspaceId, conversationId);
    },
    [workspaceId, isStreaming],
  );

  // Load conversations when workspace changes
  const loadConversations = useCallback(async () => {
    if (!client || !userId || !workspaceId) {
      setConversations([]);
      setActiveConversationIdState(null);
      setMessages([]);
      return;
    }

    setLoadingConversations(true);
    setChatError('');

    try {
      const { data, error } = await client
        .from('conversations')
        .select('id, workspace_id, user_id, title, model, created_at, updated_at')
        .eq('workspace_id', workspaceId)
        .eq('user_id', userId)
        .eq('is_archived', false)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      if (activeWorkspaceRef.current !== workspaceId) return;

      const list = data || [];
      setConversations(list);

      const storedId = getStoredConversationId(workspaceId);
      const validStored = list.find((c) => c.id === storedId);
      if (validStored) {
        skipNextFetchForConvRef.current = null;
        setActiveConversationIdState(validStored.id);
        setSelectedModel(validStored.model || defaultModel);
      } else {
        setActiveConversationIdState(null);
        setMessages([]);
      }
    } catch (err) {
      if (activeWorkspaceRef.current === workspaceId) {
        setChatError(
          err instanceof Error ? err.message : 'Failed to load conversations.',
        );
      }
    } finally {
      if (activeWorkspaceRef.current === workspaceId) {
        setLoadingConversations(false);
      }
    }
  }, [client, userId, workspaceId, defaultModel]);

  useEffect(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
    loadConversations();
  }, [loadConversations]);

  // Load messages when activeConversationId changes
  const loadMessages = useCallback(
    async (convId) => {
      if (!client || !userId || !workspaceId || !convId) {
        setMessages([]);
        return;
      }

      setLoadingMessages(true);
      setChatError('');

      try {
        const { data, error } = await client
          .from('messages')
          .select('id, conversation_id, workspace_id, user_id, role, content, model, status, token_count, created_at')
          .eq('conversation_id', convId)
          .eq('workspace_id', workspaceId)
          .eq('user_id', userId)
          .order('created_at', { ascending: true });

        if (error) throw error;
        setMessages(data || []);
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : 'Failed to load conversation messages.',
        );
      } finally {
        setLoadingMessages(false);
      }
    },
    [client, userId, workspaceId],
  );

  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    if (skipNextFetchForConvRef.current === activeConversationId) {
      skipNextFetchForConvRef.current = null;
      return;
    }
    loadMessages(activeConversationId);
  }, [activeConversationId, loadMessages]);

  const startNewConversation = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
    setChatError('');
    skipNextFetchForConvRef.current = null;
    setActiveConversationIdState(null);
    setStoredConversationId(workspaceId, null);
    setMessages([]);
  }, [workspaceId]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((msg) =>
        msg.status === 'streaming'
          ? {
              ...msg,
              status: 'stopped',
            }
          : msg,
      ),
    );
  }, []);

  const executeCompletion = useCallback(
    async ({ mode, prompt, assistantMessageId = null, targetConvId = activeConversationId }) => {
      if (!workspaceId || !userId) {
        setChatError('Select or create a workspace before starting a conversation.');
        return;
      }

      let accessToken = session?.access_token;
      if (!accessToken && client) {
        const { data } = await client.auth.getSession();
        accessToken = data?.session?.access_token;
      }
      if (!accessToken) {
        setChatError('Your session expired. Please sign in again.');
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);
      setChatError('');

      const tempUserId = `temp-user-${Date.now()}`;
      const tempAssistantId = `temp-assistant-${Date.now()}`;
      const nowIso = new Date().toISOString();

      if (mode === 'send') {
        setMessages((prev) => [
          ...prev,
          {
            id: tempUserId,
            conversation_id: targetConvId,
            workspace_id: workspaceId,
            user_id: userId,
            role: 'user',
            content: prompt,
            model: selectedModel,
            status: 'completed',
            created_at: nowIso,
          },
          {
            id: tempAssistantId,
            conversation_id: targetConvId,
            workspace_id: workspaceId,
            user_id: userId,
            role: 'assistant',
            content: '',
            model: selectedModel,
            status: 'streaming',
            created_at: nowIso,
          },
        ]);
      } else {
        setMessages((prev) => {
          let nextList = [...prev];
          if (assistantMessageId) {
            const idx = nextList.findIndex((m) => m.id === assistantMessageId);
            if (idx >= 0) {
              nextList = nextList.slice(0, idx);
            }
          } else {
            while (
              nextList.length > 0 &&
              nextList[nextList.length - 1].role === 'assistant'
            ) {
              nextList.pop();
            }
          }
          return [
            ...nextList,
            {
              id: tempAssistantId,
              conversation_id: targetConvId,
              workspace_id: workspaceId,
              user_id: userId,
              role: 'assistant',
              content: '',
              model: selectedModel,
              status: 'streaming',
              created_at: nowIso,
            },
          ];
        });
      }

      let resolvedConvId = targetConvId;
      let resolvedAssistantId = tempAssistantId;

      try {
        await streamImpl({
          accessToken,
          signal: controller.signal,
          payload: {
            workspaceId,
            conversationId: targetConvId,
            mode,
            prompt: mode === 'send' ? prompt : undefined,
            assistantMessageId,
            model: selectedModel,
            temperature: Number(aiSettings?.temperature ?? 0.7),
            maxTokens: Number(aiSettings?.max_tokens ?? 2048),
            stream: aiSettings?.stream_responses ?? true,
            systemPrompt: aiSettings?.system_prompt || '',
          },
          onMeta: (meta) => {
            if (meta.conversationId) {
              resolvedConvId = meta.conversationId;
              skipNextFetchForConvRef.current = meta.conversationId;
              setActiveConversationIdState(meta.conversationId);
              setStoredConversationId(workspaceId, meta.conversationId);

              setConversations((prev) => {
                const exists = prev.some((c) => c.id === meta.conversationId);
                const updatedRow = {
                  id: meta.conversationId,
                  workspace_id: workspaceId,
                  user_id: userId,
                  title: meta.title || 'New Conversation',
                  model: meta.model || selectedModel,
                  created_at: nowIso,
                  updated_at: new Date().toISOString(),
                };
                if (exists) {
                  return [
                    ...prev.map((c) =>
                      c.id === meta.conversationId
                        ? {
                            ...c,
                            title: meta.title || c.title,
                            model: meta.model || c.model,
                            updated_at: new Date().toISOString(),
                          }
                        : c,
                    ),
                  ].sort(
                    (a, b) =>
                      new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
                  );
                }
                return [updatedRow, ...prev];
              });
            }

            if (meta.assistantMessageId) {
              resolvedAssistantId = meta.assistantMessageId;
            }

            setMessages((prev) =>
              prev.map((m) => {
                if (m.id === tempUserId && meta.userMessageId) {
                  return {
                    ...m,
                    id: meta.userMessageId,
                    conversation_id: resolvedConvId,
                  };
                }
                if (m.id === tempAssistantId) {
                  return {
                    ...m,
                    id: meta.assistantMessageId || m.id,
                    conversation_id: resolvedConvId,
                  };
                }
                return m;
              }),
            );
          },
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === resolvedAssistantId || m.id === tempAssistantId
                  ? { ...m, content: `${m.content}${chunk}` }
                  : m,
              ),
            );
          },
          onDone: (done) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === resolvedAssistantId || m.id === tempAssistantId
                  ? {
                      ...m,
                      content: done?.content ?? m.content,
                      status: 'completed',
                      token_count: done?.tokenCount ?? m.token_count,
                    }
                  : m,
              ),
            );
          },
        });
      } catch (err) {
        const isAbort =
          err instanceof DOMException && err.name === 'AbortError';

        if (isAbort) {
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === resolvedAssistantId || m.id === tempAssistantId
                  ? { ...m, status: 'stopped' }
                  : m,
              )
              .filter(
                (m) =>
                  !(
                    (m.id === resolvedAssistantId || m.id === tempAssistantId) &&
                    !m.content.trim()
                  ),
              ),
          );
        } else {
          const message =
            err instanceof Error ? err.message : 'Failed to generate AI response.';
          setChatError(message);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === resolvedAssistantId || m.id === tempAssistantId
                ? {
                    ...m,
                    content: m.content || `Error: ${message}`,
                    status: 'error',
                  }
                : m,
            ),
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      workspaceId,
      userId,
      session?.access_token,
      client,
      activeConversationId,
      selectedModel,
      aiSettings,
      streamImpl,
    ],
  );

  const sendMessage = useCallback(
    async (rawPrompt) => {
      const prompt = (rawPrompt || '').trim();
      if (!prompt || isStreaming) return;
      await executeCompletion({ mode: 'send', prompt });
    },
    [executeCompletion, isStreaming],
  );

  const regenerateResponse = useCallback(
    async (assistantMessageId = null) => {
      if (isStreaming || !activeConversationId) return;
      await executeCompletion({
        mode: 'regenerate',
        assistantMessageId,
        targetConvId: activeConversationId,
      });
    },
    [executeCompletion, isStreaming, activeConversationId],
  );

  const renameConversation = useCallback(
    async (conversationId, newTitle) => {
      if (!client || !conversationId) return;
      const clean = (newTitle || '').trim();
      if (!clean) return;

      const { data, error } = await client
        .from('conversations')
        .update({ title: clean.slice(0, 200) })
        .eq('id', conversationId)
        .eq('user_id', userId)
        .select('id, title, updated_at')
        .single();

      if (error) throw error;

      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, ...data } : c)),
      );
    },
    [client, userId],
  );

  const deleteConversation = useCallback(
    async (conversationId) => {
      if (!client || !conversationId) return;

      const { error } = await client
        .from('conversations')
        .delete()
        .eq('id', conversationId)
        .eq('user_id', userId);

      if (error) throw error;

      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        skipNextFetchForConvRef.current = null;
        setActiveConversationIdState(null);
        setStoredConversationId(workspaceId, null);
        setMessages([]);
      }
    },
    [client, userId, activeConversationId, workspaceId],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId],
  );

  return {
    conversations,
    activeConversation,
    activeConversationId,
    messages,
    selectedModel,
    setSelectedModel,
    loadingConversations,
    loadingMessages,
    isStreaming,
    chatError,
    setChatError,
    selectConversation,
    startNewConversation,
    sendMessage,
    stopGeneration,
    regenerateResponse,
    renameConversation,
    deleteConversation,
    refreshConversations: loadConversations,
  };
}

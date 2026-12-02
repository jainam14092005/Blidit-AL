import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeErrorMessage } from '@/lib/errorMessages';
import { supabase } from '@/lib/supabase';
import { createWorkspaceService } from '@/services/workspaceService';

const ACTIVE_WORKSPACE_KEY = 'bildit_active_workspace_id';

const DEFAULT_AI_SETTINGS = {
  default_model: 'gpt-4o-mini',
  system_prompt: '',
  temperature: 0.7,
  max_tokens: 2048,
  stream_responses: true,
};

export function useWorkspace(userId, client = supabase) {
  const workspaceSvc = useMemo(() => createWorkspaceService(client), [client]);

  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState(() => {
    try {
      return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || null;
    } catch {
      return null;
    }
  });
  const [aiSettings, setAiSettings] = useState(DEFAULT_AI_SETTINGS);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');

  const setActiveWorkspaceId = useCallback((workspaceId) => {
    setActiveWorkspaceIdState(workspaceId);
    try {
      if (workspaceId) {
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
      } else {
        localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadWorkspacesAndSettings = useCallback(async () => {
    if (!client || !userId) {
      setWorkspaces([]);
      setAiSettings(DEFAULT_AI_SETTINGS);
      return;
    }

    setLoadingWorkspaces(true);
    setWorkspaceError('');

    try {
      const [enrichedWorkspaces, settingsRes] = await Promise.all([
        workspaceSvc.listWorkspaces(userId),
        client
          .from('ai_settings')
          .select('*')
          .eq('user_id', userId)
          .is('workspace_id', null)
          .maybeSingle(),
      ]);

      setWorkspaces(enrichedWorkspaces);

      if (enrichedWorkspaces.length > 0) {
        setActiveWorkspaceIdState((prev) => {
          const exists = enrichedWorkspaces.some((w) => w.id === prev);
          const nextId = exists ? prev : enrichedWorkspaces[0].id;
          try {
            localStorage.setItem(ACTIVE_WORKSPACE_KEY, nextId);
          } catch {
            // ignore
          }
          return nextId;
        });
      } else {
        setActiveWorkspaceId(null);
      }

      if (!settingsRes.error && settingsRes.data) {
        setAiSettings({
          ...DEFAULT_AI_SETTINGS,
          ...settingsRes.data,
          temperature: Number(settingsRes.data.temperature ?? 0.7),
          max_tokens: Number(settingsRes.data.max_tokens ?? 2048),
        });
      } else {
        setAiSettings(DEFAULT_AI_SETTINGS);
      }
    } catch (err) {
      setWorkspaceError(normalizeErrorMessage(err, 'Failed to load workspaces.'));
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [client, userId, workspaceSvc, setActiveWorkspaceId]);

  useEffect(() => {
    loadWorkspacesAndSettings();
  }, [loadWorkspacesAndSettings]);

  const createWorkspace = useCallback(
    async (payload) => {
      if (!client || !userId) throw new Error('Authentication required.');
      const created = await workspaceSvc.createWorkspace(payload);
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(created.id);
      return created;
    },
    [client, userId, workspaceSvc, setActiveWorkspaceId],
  );

  const updateWorkspace = useCallback(
    async (workspaceId, updates) => {
      const data = await workspaceSvc.updateWorkspace(workspaceId, updates);
      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === workspaceId ? { ...ws, ...data } : ws)),
      );
      return data;
    },
    [workspaceSvc],
  );

  const uploadWorkspaceLogo = useCallback(
    async (workspaceId, file) => {
      const data = await workspaceSvc.uploadLogo(workspaceId, file);
      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === workspaceId ? { ...ws, ...data } : ws)),
      );
      return data;
    },
    [workspaceSvc],
  );

  const deleteWorkspace = useCallback(
    async (workspaceId) => {
      await workspaceSvc.deleteWorkspace(workspaceId);
      setWorkspaces((prev) => {
        const remaining = prev.filter((ws) => ws.id !== workspaceId);
        if (activeWorkspaceId === workspaceId) {
          setActiveWorkspaceId(remaining[0]?.id || null);
        }
        return remaining;
      });
      return true;
    },
    [workspaceSvc, activeWorkspaceId, setActiveWorkspaceId],
  );

  const saveAiSettings = useCallback(
    async (nextSettings) => {
      if (!client || !userId) throw new Error('Authentication required.');

      const payload = {
        user_id: userId,
        workspace_id: null,
        default_model: nextSettings.default_model || 'gpt-4o-mini',
        system_prompt: (nextSettings.system_prompt || '').trim(),
        temperature: Number(nextSettings.temperature ?? 0.7),
        max_tokens: Number(nextSettings.max_tokens ?? 2048),
        stream_responses: Boolean(nextSettings.stream_responses),
      };

      const { data: existing } = await client
        .from('ai_settings')
        .select('id')
        .eq('user_id', userId)
        .is('workspace_id', null)
        .maybeSingle();

      let saved;
      if (existing?.id) {
        const { data, error } = await client
          .from('ai_settings')
          .update(payload)
          .eq('id', existing.id)
          .select('*')
          .single();
        if (error) throw error;
        saved = data;
      } else {
        const { data, error } = await client
          .from('ai_settings')
          .insert(payload)
          .select('*')
          .single();
        if (error) throw error;
        saved = data;
      }

      const normalized = {
        ...DEFAULT_AI_SETTINGS,
        ...saved,
        temperature: Number(saved.temperature),
        max_tokens: Number(saved.max_tokens),
      };
      setAiSettings(normalized);
      return normalized;
    },
    [client, userId],
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((ws) => ws.id === activeWorkspaceId) || null,
    [workspaces, activeWorkspaceId],
  );

  return {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    setActiveWorkspaceId,
    aiSettings,
    loadingWorkspaces,
    workspaceError,
    refreshWorkspaces: loadWorkspacesAndSettings,
    createWorkspace,
    updateWorkspace,
    uploadWorkspaceLogo,
    deleteWorkspace,
    saveAiSettings,
  };
}

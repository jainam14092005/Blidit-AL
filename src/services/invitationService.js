import { supabase } from '@/lib/supabase';

export function createInvitationService(client = supabase) {
  const ensureClient = () => {
    if (!client) throw new Error('Supabase is not configured.');
    return client;
  };

  return {
    async listWorkspaceInvitations(workspaceId) {
      const c = ensureClient();
      if (!workspaceId) return [];
      const { data, error } = await c
        .from('workspace_invitations')
        .select('id, workspace_id, email, role, status, expires_at, created_at, invited_by')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },

    async createInvitation({ workspaceId, email, role = 'member', expiresInHours = 168 }) {
      const c = ensureClient();
      const { data, error } = await c.rpc('create_workspace_invitation', {
        p_workspace_id: workspaceId,
        p_email: (email || '').trim().toLowerCase(),
        p_role: role,
        p_expires_in_hours: expiresInHours,
      });
      if (error) throw error;
      return data;
    },

    async getInvitationPreview(token) {
      const c = ensureClient();
      const { data, error } = await c.rpc('get_invitation_preview', {
        p_token: token,
      });
      if (error) throw error;
      return data;
    },

    async acceptInvitation(token) {
      const c = ensureClient();
      const { data, error } = await c.rpc('accept_workspace_invitation', {
        p_token: token,
      });
      if (error) throw error;
      return data;
    },

    async rejectInvitation(token) {
      const c = ensureClient();
      const { data, error } = await c.rpc('reject_workspace_invitation', {
        p_token: token,
      });
      if (error) throw error;
      return data;
    },

    async revokeInvitation(invitationId) {
      const c = ensureClient();
      const { data, error } = await c.rpc('revoke_workspace_invitation', {
        p_invitation_id: invitationId,
      });
      if (error) throw error;
      return data;
    },
  };
}

export const invitationService = createInvitationService();

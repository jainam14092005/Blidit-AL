import { supabase } from '@/lib/supabase';

export function createMemberService(client = supabase) {
  const ensureClient = () => {
    if (!client) throw new Error('Supabase is not configured.');
    return client;
  };

  return {
    async listMembers(workspaceId) {
      const c = ensureClient();
      if (!workspaceId) return [];

      const { data: memberRows, error } = await c
        .from('workspace_members')
        .select('id, workspace_id, user_id, role, created_at')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      const userIds = (memberRows || []).map((m) => m.user_id);

      let profileMap = new Map();
      if (userIds.length > 0) {
        const { data: profiles, error: profError } = await c
          .from('profiles')
          .select('id, email, full_name, avatar_url, job_title')
          .in('id', userIds);

        if (!profError && profiles) {
          profileMap = new Map(profiles.map((p) => [p.id, p]));
        }
      }

      return (memberRows || []).map((member) => ({
        ...member,
        profile: profileMap.get(member.user_id) || null,
      }));
    },

    async updateMemberRole(workspaceId, targetUserId, newRole) {
      const c = ensureClient();
      const { data, error } = await c.rpc('update_workspace_member_role', {
        p_workspace_id: workspaceId,
        p_target_user_id: targetUserId,
        p_new_role: newRole,
      });
      if (error) throw error;
      return data;
    },

    async removeMember(workspaceId, targetUserId) {
      const c = ensureClient();
      const { data, error } = await c.rpc('remove_workspace_member', {
        p_workspace_id: workspaceId,
        p_target_user_id: targetUserId,
      });
      if (error) throw error;
      return data;
    },
  };
}

export const memberService = createMemberService();

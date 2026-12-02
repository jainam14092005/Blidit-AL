import { validateImageUpload } from '@/lib/errorMessages';
import { supabase } from '@/lib/supabase';

export function createWorkspaceService(client = supabase) {
  const ensureClient = () => {
    if (!client) throw new Error('Supabase is not configured.');
    return client;
  };

  return {
    async listWorkspaces(userId) {
      const c = ensureClient();
      if (!userId) return [];

      const [wsRes, memberRes] = await Promise.all([
        c
          .from('workspaces')
          .select('id, name, slug, description, logo_url, industry, company_size, country, state, city, owner_id, created_by, created_at, updated_at')
          .order('created_at', { ascending: true }),
        c
          .from('workspace_members')
          .select('workspace_id, role')
          .eq('user_id', userId),
      ]);

      if (wsRes.error) throw wsRes.error;
      if (memberRes.error) throw memberRes.error;

      const roleMap = new Map(
        (memberRes.data || []).map((m) => [m.workspace_id, m.role]),
      );

      return (wsRes.data || []).map((ws) => ({
        ...ws,
        role: roleMap.get(ws.id) || (ws.owner_id === userId ? 'owner' : 'member'),
      }));
    },

    async createWorkspace({
      name,
      description = '',
      industry = '',
      companySize = '',
      country = '',
      state = '',
      city = '',
      logoUrl = null,
    }) {
      const c = ensureClient();
      const trimmed = (name || '').trim();
      if (!trimmed) throw new Error('Workspace name is required.');

      const { data, error } = await c.rpc('create_workspace_with_owner', {
        p_name: trimmed,
        p_description: (description || '').trim(),
        p_industry: (industry || '').trim(),
        p_company_size: (companySize || '').trim(),
        p_country: (country || '').trim(),
        p_state: (state || '').trim(),
        p_city: (city || '').trim(),
        p_logo_url: logoUrl,
      });

      if (error) throw error;
      return { ...data, role: 'owner' };
    },

    async updateWorkspace(workspaceId, updates) {
      const c = ensureClient();
      if (!workspaceId) throw new Error('Workspace ID is required.');

      const allowed = {};
      if (updates.name !== undefined) allowed.name = String(updates.name).trim();
      if (updates.description !== undefined) allowed.description = String(updates.description).trim();
      if (updates.industry !== undefined) allowed.industry = String(updates.industry).trim();
      if (updates.company_size !== undefined) allowed.company_size = String(updates.company_size).trim();
      if (updates.country !== undefined) allowed.country = String(updates.country).trim();
      if (updates.state !== undefined) allowed.state = String(updates.state).trim();
      if (updates.city !== undefined) allowed.city = String(updates.city).trim();
      if (updates.logo_url !== undefined) allowed.logo_url = updates.logo_url;

      const { data, error } = await c
        .from('workspaces')
        .update(allowed)
        .eq('id', workspaceId)
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async deleteWorkspace(workspaceId) {
      const c = ensureClient();
      if (!workspaceId) throw new Error('Workspace ID is required.');

      const { error } = await c
        .from('workspaces')
        .delete()
        .eq('id', workspaceId);

      if (error) throw error;
      return true;
    },

    async uploadLogo(workspaceId, file) {
      const c = ensureClient();
      if (!workspaceId) throw new Error('Workspace ID is required.');
      const validationError = validateImageUpload(file);
      if (validationError) throw new Error(validationError);

      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const filePath = `${workspaceId}/logo-${Date.now()}.${ext}`;

      const { error: uploadError } = await c.storage
        .from('workspace-logos')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
          contentType: file.type,
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = c.storage.from('workspace-logos').getPublicUrl(filePath);
      const logoUrl = urlData?.publicUrl;

      return this.updateWorkspace(workspaceId, { logo_url: logoUrl });
    },
  };
}

export const workspaceService = createWorkspaceService();

import { validateImageUpload } from '@/lib/errorMessages';
import { supabase } from '@/lib/supabase';

export function createProfileService(client = supabase) {
  const ensureClient = () => {
    if (!client) throw new Error('Supabase is not configured.');
    return client;
  };

  return {
    async getProfile(userId) {
      const c = ensureClient();
      if (!userId) return null;
      const { data, error } = await c
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },

    async updateProfile(userId, updates) {
      const c = ensureClient();
      if (!userId) throw new Error('Authentication required.');

      const allowed = {};
      if (updates.email !== undefined) allowed.email = String(updates.email).trim();
      if (updates.full_name !== undefined) allowed.full_name = String(updates.full_name).trim();
      if (updates.phone !== undefined) allowed.phone = String(updates.phone).trim();
      if (updates.job_title !== undefined) allowed.job_title = String(updates.job_title).trim();
      if (updates.company_name !== undefined) allowed.company_name = String(updates.company_name).trim();
      if (updates.country !== undefined) allowed.country = String(updates.country).trim();
      if (updates.state !== undefined) allowed.state = String(updates.state).trim();
      if (updates.city !== undefined) allowed.city = String(updates.city).trim();
      if (updates.avatar_url !== undefined) allowed.avatar_url = updates.avatar_url;
      if (updates.onboarding_completed !== undefined) {
        allowed.onboarding_completed = Boolean(updates.onboarding_completed);
      }

      const { data: existing } = await c
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle();

      if (existing?.id) {
        const { data, error } = await c
          .from('profiles')
          .update(allowed)
          .eq('id', userId)
          .select('*')
          .single();

        if (error) throw error;
        return data;
      }

      const { data, error } = await c
        .from('profiles')
        .insert({ id: userId, email: allowed.email || '', ...allowed })
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async uploadAvatar(userId, file) {
      const c = ensureClient();
      if (!userId) throw new Error('Authentication required.');
      const validationError = validateImageUpload(file);
      if (validationError) throw new Error(validationError);

      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const filePath = `${userId}/avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await c.storage
        .from('avatars')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
          contentType: file.type,
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = c.storage.from('avatars').getPublicUrl(filePath);
      const avatarUrl = urlData?.publicUrl;

      const { data, error } = await c
        .from('profiles')
        .update({ avatar_url: avatarUrl })
        .eq('id', userId)
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async getPreferences(userId) {
      const c = ensureClient();
      if (!userId) return null;
      const { data, error } = await c
        .from('user_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },

    async savePreferences(userId, prefs) {
      const c = ensureClient();
      if (!userId) throw new Error('Authentication required.');

      const payload = {
        user_id: userId,
        theme: ['dark', 'light', 'system'].includes(prefs.theme) ? prefs.theme : 'dark',
        compact_sidebar: Boolean(prefs.compact_sidebar),
        email_notifications: Boolean(prefs.email_notifications),
        workspace_alerts: Boolean(prefs.workspace_alerts),
        security_alerts: Boolean(prefs.security_alerts),
        product_updates: Boolean(prefs.product_updates),
      };

      const existing = await this.getPreferences(userId);
      if (existing?.id) {
        const { data, error } = await c
          .from('user_preferences')
          .update(payload)
          .eq('user_id', userId)
          .select('*')
          .single();
        if (error) throw error;
        return data;
      }

      const { data, error } = await c
        .from('user_preferences')
        .insert(payload)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    },
  };
}

export const profileService = createProfileService();

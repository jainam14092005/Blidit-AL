import { supabase } from '@/lib/supabase';

export function createAuthService(client = supabase) {
  const ensureClient = () => {
    if (!client) throw new Error('Supabase is not configured.');
    return client;
  };

  return {
    async getSession() {
      const c = ensureClient();
      const { data, error } = await c.auth.getSession();
      if (error) throw error;
      return data?.session ?? null;
    },

    onAuthStateChange(callback) {
      const c = ensureClient();
      return c.auth.onAuthStateChange(callback);
    },

    async signInWithPassword({ email, password }) {
      const c = ensureClient();
      const { data, error } = await c.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;
      return data;
    },

    async signUp({ email, password, fullName, workspaceName }) {
      const c = ensureClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const options = {
        data: {
          full_name: (fullName || '').trim(),
          ...(workspaceName ? { workspace_name: workspaceName.trim() } : {}),
        },
        ...(origin ? { emailRedirectTo: `${origin}/auth/callback` } : {}),
      };
      const { data, error } = await c.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options,
      });
      if (error) throw error;
      return data;
    },

    async signInWithGoogle(redirectPath = '/auth/callback') {
      const c = ensureClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { data, error } = await c.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${origin}${redirectPath}`,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });
      if (error) throw error;
      return data;
    },

    async requestPasswordReset(email) {
      const c = ensureClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { data, error } = await c.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        origin ? { redirectTo: `${origin}/reset-password` } : undefined,
      );
      if (error) throw error;
      return data;
    },

    async updatePassword(newPassword) {
      const c = ensureClient();
      const { data, error } = await c.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return data;
    },

    async signOut() {
      const c = ensureClient();
      const { error } = await c.auth.signOut();
      if (error) throw error;
    },
  };
}

export const authService = createAuthService();

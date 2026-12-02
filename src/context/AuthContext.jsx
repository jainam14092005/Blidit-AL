import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeErrorMessage } from '@/lib/errorMessages';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { createAuthService } from '@/services/authService';
import { createProfileService } from '@/services/profileService';

export const AuthContext = createContext(null);

export function AuthProvider({ children, client = supabase }) {
  const authSvc = useMemo(() => createAuthService(client), [client]);
  const profileSvc = useMemo(() => createProfileService(client), [client]);

  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [loading, setLoading] = useState(Boolean(client));
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const [authError, setAuthError] = useState('');

  const loadUserRecords = useCallback(
    async (userId) => {
      if (!client || !userId) {
        setProfile(null);
        setPreferences(null);
        return null;
      }

      const [profResult, prefResult] = await Promise.allSettled([
        profileSvc.getProfile(userId),
        profileSvc.getPreferences(userId),
      ]);

      const nextProfile = profResult.status === 'fulfilled' ? profResult.value : null;
      const nextPrefs = prefResult.status === 'fulfilled' ? prefResult.value : null;
      setProfile(nextProfile);
      setPreferences(nextPrefs);
      return nextProfile;
    },
    [client, profileSvc],
  );

  useEffect(() => {
    if (!client) {
      return;
    }

    let isMounted = true;

    async function bootstrapSession() {
      try {
        const currentSession = await authSvc.getSession();
        if (!isMounted) return;

        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user?.id) {
          await loadUserRecords(currentSession.user.id);
        }
      } catch (err) {
        if (isMounted) {
          setAuthError(normalizeErrorMessage(err, 'Failed to verify authentication session.'));
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    bootstrapSession();

    const {
      data: { subscription },
    } = authSvc.onAuthStateChange(async (event, nextSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecoveryMode(false);
      }

      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user?.id) {
        await loadUserRecords(nextSession.user.id);
      } else {
        setProfile(null);
        setPreferences(null);
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, [client, authSvc, loadUserRecords]);

  const signIn = useCallback(
    async ({ email, password }) => {
      setAuthError('');
      try {
        const data = await authSvc.signInWithPassword({ email, password });
        return data;
      } catch (err) {
        const msg = normalizeErrorMessage(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [authSvc],
  );

  const signUp = useCallback(
    async ({ email, password, fullName, workspaceName }) => {
      setAuthError('');
      try {
        const data = await authSvc.signUp({ email, password, fullName, workspaceName });
        return data;
      } catch (err) {
        const msg = normalizeErrorMessage(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [authSvc],
  );

  const signInWithGoogle = useCallback(
    async (redirectPath) => {
      setAuthError('');
      try {
        return await authSvc.signInWithGoogle(redirectPath);
      } catch (err) {
        const msg = normalizeErrorMessage(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [authSvc],
  );

  const requestPasswordReset = useCallback(
    async (email) => {
      setAuthError('');
      try {
        return await authSvc.requestPasswordReset(email);
      } catch (err) {
        const msg = normalizeErrorMessage(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [authSvc],
  );

  const updatePassword = useCallback(
    async (newPassword) => {
      setAuthError('');
      try {
        const data = await authSvc.updatePassword(newPassword);
        setPasswordRecoveryMode(false);
        return data;
      } catch (err) {
        const msg = normalizeErrorMessage(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [authSvc],
  );

  const signOut = useCallback(async () => {
    setAuthError('');
    try {
      await authSvc.signOut();
      setSession(null);
      setUser(null);
      setProfile(null);
      setPreferences(null);
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, [authSvc]);

  const updateProfile = useCallback(
    async (updates) => {
      if (!user?.id) throw new Error('Not authenticated.');
      const updated = await profileSvc.updateProfile(user.id, {
        email: user.email || '',
        ...updates,
      });
      setProfile(updated);
      return updated;
    },
    [profileSvc, user?.id, user?.email],
  );

  const uploadAvatar = useCallback(
    async (file) => {
      if (!user?.id) throw new Error('Not authenticated.');
      const updated = await profileSvc.uploadAvatar(user.id, file);
      setProfile(updated);
      return updated;
    },
    [profileSvc, user?.id],
  );

  const savePreferences = useCallback(
    async (nextPrefs) => {
      if (!user?.id) throw new Error('Not authenticated.');
      const saved = await profileSvc.savePreferences(user.id, nextPrefs);
      setPreferences(saved);
      return saved;
    },
    [profileSvc, user?.id],
  );

  const value = useMemo(
    () => ({
      isConfigured: Boolean(client) || isSupabaseConfigured,
      session,
      user,
      profile,
      preferences,
      loading,
      passwordRecoveryMode,
      authError,
      setAuthError,
      signIn,
      signUp,
      signInWithGoogle,
      requestPasswordReset,
      updatePassword,
      signOut,
      refreshProfile: () => loadUserRecords(user?.id),
      updateProfile,
      uploadAvatar,
      savePreferences,
    }),
    [
      client,
      session,
      user,
      profile,
      preferences,
      loading,
      passwordRecoveryMode,
      authError,
      signIn,
      signUp,
      signInWithGoogle,
      requestPasswordReset,
      updatePassword,
      signOut,
      loadUserRecords,
      updateProfile,
      uploadAvatar,
      savePreferences,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

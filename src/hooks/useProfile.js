import { useAuth } from '@/hooks/useAuth';

export function useProfile() {
  const {
    user,
    profile,
    preferences,
    updateProfile,
    uploadAvatar,
    savePreferences,
    refreshProfile,
  } = useAuth();

  return {
    user,
    profile,
    preferences,
    updateProfile,
    uploadAvatar,
    savePreferences,
    refreshProfile,
    onboardingCompleted: Boolean(profile?.onboarding_completed),
  };
}

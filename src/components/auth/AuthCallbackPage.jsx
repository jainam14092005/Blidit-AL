import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/hooks/useAuth';

export function AuthCallbackPage() {
  const { user, profile, loading, passwordRecoveryMode } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;

    if (passwordRecoveryMode) {
      navigate('/reset-password', { replace: true });
      return;
    }

    if (!user) {
      navigate('/login', { replace: true });
      return;
    }

    if (profile && profile.onboarding_completed === false) {
      navigate('/onboarding', { replace: true });
      return;
    }

    navigate('/', { replace: true });
  }, [user, profile, loading, passwordRecoveryMode, navigate]);

  return (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-4 bg-[#0B1117] bildit-ambient-glow">
      <BrandLogo size="lg" />
      <p className="text-xs text-[#9BA9B5]">Completing authentication...</p>
    </div>
  );
}

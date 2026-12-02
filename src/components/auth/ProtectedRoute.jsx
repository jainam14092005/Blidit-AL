import { Navigate, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/hooks/useAuth';

export function ProtectedRoute({
  children,
  requireOnboarding = true,
}) {
  const { user, profile, loading, passwordRecoveryMode } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center gap-4 bg-[var(--bildit-bg-canvas)] bildit-ambient-glow">
        <BrandLogo size="lg" />
        <div className="flex items-center gap-2 text-xs text-[var(--bildit-text-muted)]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#FFB000]" />
          Verifying BILDIT session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (passwordRecoveryMode && location.pathname !== '/reset-password') {
    return <Navigate to="/reset-password" replace />;
  }

  if (
    requireOnboarding &&
    profile &&
    profile.onboarding_completed === false &&
    location.pathname !== '/onboarding'
  ) {
    return <Navigate to="/onboarding" replace />;
  }

  return children;
}

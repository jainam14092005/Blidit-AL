import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/hooks/useAuth';
import { validatePasswordStrength } from '@/lib/errorMessages';

export function RegisterForm() {
  const { isConfigured, signUp, signInWithGoogle, authError, setAuthError } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [verificationSentEmail, setVerificationSentEmail] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setAuthError?.('');

    if (!fullName.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
      setLocalError(strengthError);
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    if (!termsAccepted) {
      setLocalError('You must accept the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUp({
        email,
        password,
        fullName,
      });

      if (!result?.session) {
        setVerificationSentEmail(email.trim());
        toast.info(
          'Verify your email',
          'We sent a verification link to your inbox.',
        );
      } else {
        toast.success('Account created', 'Let us set up your workspace.');
        const from = location.state?.from;
        navigate(from || '/onboarding', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setLocalError(msg);
      toast.error('Registration failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignup = async () => {
    setLocalError('');
    try {
      await signInWithGoogle('/auth/callback');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign up failed.';
      setLocalError(msg);
      toast.error('Google Sign-Up failed', msg);
    }
  };

  const displayError = localError || authError;

  return (
    <AuthLayout
      title="Create your account"
      description="Start your BILDIT AI workspace with enterprise multi-tenant security."
    >
      {verificationSentEmail ? (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-100"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-emerald-300">
                Verification email sent
              </p>
              <p className="leading-relaxed text-emerald-100/90">
                We sent a confirmation link to <strong>{verificationSentEmail}</strong>.
                Verify your email address and then sign in to complete onboarding.
              </p>
            </div>
          </div>
          <Button asChild className="w-full" variant="outline">
            <Link to="/login">Go to Sign In</Link>
          </Button>
        </div>
      ) : (
        <>
          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{displayError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="register-fullname">Full Name</Label>
              <Input
                id="register-fullname"
                type="text"
                autoComplete="name"
                placeholder="Alex Morgan"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={submitting || !isConfigured}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-email">Work Email</Label>
              <Input
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting || !isConfigured}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-password">Password</Label>
              <div className="relative">
                <Input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Min 8 chars, upper, lower & number"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting || !isConfigured}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-confirm-password">Confirm Password</Label>
              <Input
                id="register-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting || !isConfigured}
                required
              />
            </div>

            <label className="flex items-start gap-2 text-xs leading-relaxed text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-[#0B1117] accent-[#FFB000]"
              />
              <span>
                I agree to the{' '}
                <span className="font-medium text-[#FFB000]">Terms of Service</span> and{' '}
                <span className="font-medium text-[#FFB000]">Privacy Policy</span>.
              </span>
            </label>

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || !isConfigured}
            >
              {submitting ? 'Creating account...' : 'Create Account'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleGoogleSignup}
            disabled={submitting || !isConfigured}
          >
            Continue with Google
          </Button>
        </>
      )}

      <p className="pt-1 text-center text-xs text-[#9BA9B5]">
        Already have an account?{' '}
        <Link
          to="/login"
          state={location.state}
          className="font-semibold text-[#FFB000] hover:text-[#FFC233] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

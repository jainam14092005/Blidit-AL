import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/hooks/useAuth';
import { validatePasswordStrength } from '@/lib/errorMessages';

export function ForgotPasswordForm({ mode = 'request' }) {
  const { isConfigured, requestPasswordReset, updatePassword, passwordRecoveryMode } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const isResetMode = mode === 'reset' || passwordRecoveryMode;

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
      toast.success('Reset email sent', 'Check your inbox for the password recovery link.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send reset email.';
      setError(msg);
      toast.error('Reset request failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmNewPassword = async (e) => {
    e.preventDefault();
    setError('');

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      setError(strengthError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(newPassword);
      toast.success('Password updated', 'Your password has been reset successfully.');
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reset link may have expired.';
      setError(msg);
      toast.error('Password reset failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (isResetMode) {
    return (
      <AuthLayout
        title="Set a new password"
        description="Choose a strong password for your BILDIT AI account."
      >
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleConfirmNewPassword} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">New Password</Label>
            <Input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              placeholder="Min 8 chars, upper, lower & number"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting || !isConfigured}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password">Confirm New Password</Label>
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Confirm your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting || !isConfigured}
              required
            />
          </div>

          <Button type="submit" className="w-full" disabled={submitting || !isConfigured}>
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Updating password...' : 'Update Password'}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter your email address and we will send a secure recovery link."
    >
      {sent ? (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-100"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-emerald-300">Recovery email sent</p>
              <p className="mt-1 leading-relaxed text-emerald-100/90">
                If an account exists for <strong>{email}</strong>, a password reset link
                has been sent.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login">Back to Sign In</Link>
          </Button>
        </div>
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Work Email</Label>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting || !isConfigured}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting || !isConfigured}>
              <Mail className="h-4 w-4" />
              {submitting ? 'Sending link...' : 'Send Reset Link'}
            </Button>
          </form>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9BA9B5] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </>
      )}
    </AuthLayout>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Building2, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/hooks/useAuth';
import { normalizeErrorMessage } from '@/lib/errorMessages';
import { supabase } from '@/lib/supabase';
import { createInvitationService } from '@/services/invitationService';

export function AcceptInvitationPage({
  client = supabase,
  onWorkspaceJoined,
}) {
  const { token } = useParams();
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const invitationSvc = useMemo(() => createInvitationService(client), [client]);

  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!token) {
        setError('Missing invitation token.');
        setLoadingPreview(false);
        return;
      }
      setLoadingPreview(true);
      setError('');
      try {
        const data = await invitationSvc.getInvitationPreview(token);
        if (!cancelled) setPreview(data);
      } catch (err) {
        if (!cancelled) {
          setError(normalizeErrorMessage(err, 'Invalid or expired invitation.'));
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token, invitationSvc]);

  const handleAccept = async () => {
    setProcessing(true);
    setError('');
    try {
      const workspace = await invitationSvc.acceptInvitation(token);
      await onWorkspaceJoined?.(workspace);
      toast.success('Invitation accepted', `Joined ${workspace.name}.`);
      navigate('/', { replace: true });
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Could not accept invitation.');
      setError(msg);
      toast.error('Invitation error', msg);
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    setProcessing(true);
    setError('');
    try {
      await invitationSvc.rejectInvitation(token);
      toast.info('Invitation declined', 'You declined the workspace invitation.');
      navigate('/', { replace: true });
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Could not decline invitation.');
      setError(msg);
      toast.error('Error', msg);
    } finally {
      setProcessing(false);
    }
  };

  const isPending = preview?.status === 'pending';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bildit-bg-canvas)] px-4 py-10 bildit-ambient-glow">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandLogo size="lg" />
        </div>

        <Card className="border-slate-800/90 bg-[#151E27]/95 shadow-2xl">
          <CardHeader>
            <CardTitle style={{ fontFamily: 'var(--font-display)' }}>
              Workspace Invitation
            </CardTitle>
            <CardDescription>
              Join an organization on BILDIT AI.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {loadingPreview || authLoading ? (
              <p className="py-6 text-center text-xs text-[#9BA9B5]">
                Validating invitation token...
              </p>
            ) : error ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
                <Button asChild variant="outline" className="w-full">
                  <Link to={user ? '/' : '/login'}>
                    {user ? 'Return to Dashboard' : 'Go to Sign In'}
                  </Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#073B50] text-[#FFB000]">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {preview.workspace_name}
                        </p>
                        {preview.workspace_industry && (
                          <p className="text-[11px] text-[#9BA9B5]">
                            {preview.workspace_industry}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge variant="amber" className="uppercase text-[10px]">
                      {preview.role}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#9BA9B5] pt-1 border-t border-slate-800/80">
                    <span>Recipient: {preview.email_hint}</span>
                    <span className="inline-flex items-center gap-1 capitalize">
                      <Clock className="h-3 w-3" />
                      {preview.status}
                    </span>
                  </div>
                </div>

                {!isPending ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[#9BA9B5]">
                      This invitation is <strong>{preview.status}</strong> and can no
                      longer be accepted.
                    </p>
                    <Button asChild variant="outline" className="w-full">
                      <Link to={user ? '/' : '/login'}>Return</Link>
                    </Button>
                  </div>
                ) : !user ? (
                  <div className="space-y-2.5">
                    <p className="text-xs text-[#9BA9B5]">
                      Sign in or create an account with the invited email address to
                      join this workspace.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button asChild>
                        <Link to="/login" state={{ from: location.pathname }}>
                          Sign In
                        </Link>
                      </Button>
                      <Button asChild variant="outline">
                        <Link to="/register" state={{ from: location.pathname }}>
                          Create Account
                        </Link>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleReject}
                      disabled={processing}
                    >
                      <XCircle className="h-4 w-4" />
                      Decline
                    </Button>
                    <Button
                      type="button"
                      onClick={handleAccept}
                      disabled={processing}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {processing ? 'Joining...' : 'Accept & Join'}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

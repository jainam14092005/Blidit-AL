import { useState } from 'react';
import { AlertCircle, Check, Copy, MailPlus, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { normalizeErrorMessage } from '@/lib/errorMessages';
import { WORKSPACE_ROLES } from '@/lib/permissions';

export function InvitationModal({
  open,
  onOpenChange,
  workspaceName,
  canInviteAdmin,
  onCreateInvitation,
}) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(WORKSPACE_ROLES.MEMBER);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdInvite, setCreatedInvite] = useState(null);
  const [copied, setCopied] = useState(false);

  const resetAndClose = (nextOpen) => {
    if (!nextOpen) {
      setEmail('');
      setRole(WORKSPACE_ROLES.MEMBER);
      setError('');
      setCreatedInvite(null);
      setCopied(false);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const invite = await onCreateInvitation({
        email: cleanEmail,
        role: canInviteAdmin ? role : WORKSPACE_ROLES.MEMBER,
      });
      setCreatedInvite(invite);
      toast.success('Invitation created', `Invite ready for ${cleanEmail}.`);
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Unable to create invitation.');
      setError(msg);
      toast.error('Invitation failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const inviteUrl = createdInvite?.invite_token
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/invite/${createdInvite.invite_token}`
    : '';

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success('Copied', 'Secure invitation link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy failed', 'Unable to copy invitation link.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#FFB000]/30 bg-[#FFB000]/15 text-[#FFB000]">
            <MailPlus className="h-5 w-5" />
          </div>
          <DialogTitle>Invite Team Member</DialogTitle>
          <DialogDescription>
            Send a secure, single-use workspace invitation for{' '}
            <strong className="text-slate-200">{workspaceName}</strong>.
          </DialogDescription>
        </DialogHeader>

        {createdInvite ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-100 space-y-2">
              <p className="font-semibold text-emerald-300">
                Invitation Link Ready (Expires in 7 days)
              </p>
              <p className="text-emerald-100/85">
                Share this private link with <strong>{createdInvite.email}</strong>. Only
                an account matching that verified email can accept it.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Input value={inviteUrl} readOnly className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                className="shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
            </div>

            <DialogFooter>
              <Button type="button" onClick={() => resetAndClose(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Teammate Email</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="teammate@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                autoFocus
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Workspace Role</Label>
              <Select
                value={role}
                onValueChange={setRole}
                disabled={submitting || !canInviteAdmin}
              >
                <SelectTrigger id="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={WORKSPACE_ROLES.MEMBER}>
                    Member — Access workspace, research &amp; permitted leads
                  </SelectItem>
                  {canInviteAdmin && (
                    <SelectItem value={WORKSPACE_ROLES.ADMIN}>
                      Admin — Manage members, settings, research &amp; leads
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              {!canInviteAdmin && (
                <p className="flex items-center gap-1 text-[11px] text-[#9BA9B5]">
                  <Shield className="h-3 w-3 text-[#FFB000]" />
                  Only workspace owners can invite Admin users.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => resetAndClose(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || !email.trim()}>
                {submitting ? 'Creating invite...' : 'Generate Invite Link'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

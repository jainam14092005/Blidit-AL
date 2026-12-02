import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, MailPlus, Shield, Trash2, UserMinus, Users } from 'lucide-react';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/components/ui/toast';
import { InvitationModal } from '@/components/workspace/InvitationModal';
import { usePermissions } from '@/hooks/usePermissions';
import { normalizeErrorMessage } from '@/lib/errorMessages';
import { WORKSPACE_ROLES } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';
import { createInvitationService } from '@/services/invitationService';
import { createMemberService } from '@/services/memberService';

export function TeamMembers({
  activeWorkspace,
  currentUserId,
  client = supabase,
  onStatus,
  onError,
}) {
  const toast = useToast();
  const permissions = usePermissions(activeWorkspace);
  const memberSvc = useMemo(() => createMemberService(client), [client]);
  const invitationSvc = useMemo(() => createInvitationService(client), [client]);

  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadTeamData = useCallback(async () => {
    if (!activeWorkspace?.id || !client) {
      setMembers([]);
      setInvitations([]);
      return;
    }

    setLoading(true);
    try {
      const memberRows = await memberSvc.listMembers(activeWorkspace.id);
      setMembers(memberRows);

      if (permissions.canManageMembers) {
        const invRows = await invitationSvc.listWorkspaceInvitations(activeWorkspace.id);
        setInvitations(invRows.filter((i) => i.status === 'pending'));
      } else {
        setInvitations([]);
      }
    } catch (err) {
      onError?.(normalizeErrorMessage(err, 'Failed to load workspace members.'));
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, client, memberSvc, invitationSvc, permissions.canManageMembers, onError]);

  useEffect(() => {
    loadTeamData();
  }, [loadTeamData]);

  const handleRoleChange = async (member, newRole) => {
    setBusyId(member.user_id);
    onStatus?.('');
    onError?.('');
    try {
      await memberSvc.updateMemberRole(activeWorkspace.id, member.user_id, newRole);
      setMembers((prev) =>
        prev.map((m) => (m.user_id === member.user_id ? { ...m, role: newRole } : m)),
      );
      onStatus?.('Member role updated.');
      toast.success('Role updated', `Member role changed to ${newRole}.`);
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to update member role.');
      onError?.(msg);
      toast.error('Permission denied', msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    setBusyId(member.user_id);
    onStatus?.('');
    onError?.('');
    try {
      await memberSvc.removeMember(activeWorkspace.id, member.user_id);
      setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id));
      onStatus?.('Member removed from workspace.');
      toast.info('Member removed');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to remove member.');
      onError?.(msg);
      toast.error('Action failed', msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateInvitation = async ({ email, role }) => {
    const created = await invitationSvc.createInvitation({
      workspaceId: activeWorkspace.id,
      email,
      role,
    });
    await loadTeamData();
    return created;
  };

  const handleRevokeInvitation = async (invId) => {
    setBusyId(invId);
    onStatus?.('');
    onError?.('');
    try {
      await invitationSvc.revokeInvitation(invId);
      setInvitations((prev) => prev.filter((i) => i.id !== invId));
      onStatus?.('Invitation revoked.');
      toast.info('Invitation revoked');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to revoke invitation.');
      onError?.(msg);
      toast.error('Revoke failed', msg);
    } finally {
      setBusyId(null);
    }
  };

  if (!activeWorkspace) {
    return (
      <div className="py-6 text-center text-sm text-[#9BA9B5]">
        Select a workspace to view team members.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Users className="h-4 w-4 text-[#FFB000]" />
            Workspace Members ({members.length})
          </h4>
          <p className="text-xs text-[#9BA9B5]">
            Your role: <strong className="uppercase text-[#FFC233]">{permissions.role}</strong>
          </p>
        </div>

        {permissions.canInviteMember && (
          <Button type="button" size="sm" onClick={() => setInviteOpen(true)}>
            <MailPlus className="h-3.5 w-3.5" />
            Invite Member
          </Button>
        )}
      </div>

      {loading ? (
        <p className="py-4 text-xs text-[#9BA9B5]">Loading team members...</p>
      ) : members.length === 0 ? (
        <p className="py-4 text-xs text-[#9BA9B5]">No members found.</p>
      ) : (
        <div className="space-y-2">
          {members.map((member) => {
            const isSelf = member.user_id === currentUserId;
            const canEditRole = permissions.canChangeMemberRole(member.role, isSelf);
            const canRemove = permissions.canRemoveMember(member.role, isSelf);
            const displayName =
              member.profile?.full_name || member.profile?.email || member.user_id;

            return (
              <div
                key={member.id || member.user_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1117]/80 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <UserAvatar
                    profile={member.profile}
                    className="h-8 w-8 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-100">
                      {displayName}
                      {isSelf && (
                        <span className="ml-1.5 text-[10px] text-[#FFB000]">(You)</span>
                      )}
                    </p>
                    {member.profile?.email && (
                      <p className="truncate text-[11px] text-[#9BA9B5]">
                        {member.profile.email}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canEditRole ? (
                    <Select
                      value={member.role}
                      onValueChange={(nextRole) => handleRoleChange(member, nextRole)}
                      disabled={busyId === member.user_id}
                    >
                      <SelectTrigger
                        className="h-7 w-[105px] text-[11px] uppercase"
                        aria-label={`Change role for ${displayName}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={WORKSPACE_ROLES.MEMBER}>member</SelectItem>
                        {permissions.isOwner && (
                          <SelectItem value={WORKSPACE_ROLES.ADMIN}>admin</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge
                      variant={member.role === WORKSPACE_ROLES.OWNER ? 'default' : 'secondary'}
                      className="uppercase text-[10px]"
                    >
                      {member.role}
                    </Badge>
                  )}

                  {canRemove && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleRemoveMember(member)}
                      disabled={busyId === member.user_id}
                      aria-label={isSelf ? 'Leave workspace' : `Remove ${displayName}`}
                      title={isSelf ? 'Leave workspace' : 'Remove member'}
                      className="text-slate-400 hover:text-red-400"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {permissions.canManageMembers && (
        <>
          <Separator />
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BA9B5]">
              <Clock className="h-3.5 w-3.5 text-[#FFB000]" />
              Pending Invitations ({invitations.length})
            </h4>

            {invitations.length === 0 ? (
              <p className="text-xs text-slate-500">
                No pending invitations for {activeWorkspace.name}.
              </p>
            ) : (
              <div className="space-y-2">
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1117]/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-200">{inv.email}</p>
                      <p className="text-[11px] text-[#9BA9B5]">
                        Role: <span className="uppercase">{inv.role}</span> · Expires{' '}
                        {new Date(inv.expires_at).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRevokeInvitation(inv.id)}
                      disabled={busyId === inv.id}
                      className="h-7 text-xs text-red-400 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {!permissions.canManageMembers && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1117]/60 p-3 text-xs text-[#9BA9B5]">
          <Shield className="h-4 w-4 shrink-0 text-[#FFB000]" />
          <span>
            Member accounts can view teammates. Contact a workspace Owner or Admin to invite
            new members or adjust roles.
          </span>
        </div>
      )}

      <InvitationModal
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        workspaceName={activeWorkspace.name}
        canInviteAdmin={permissions.canInviteAdmin}
        onCreateInvitation={handleCreateInvitation}
      />
    </div>
  );
}

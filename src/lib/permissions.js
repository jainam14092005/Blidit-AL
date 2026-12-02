export const WORKSPACE_ROLES = {
  OWNER: 'owner',
  ADMIN: 'admin',
  MEMBER: 'member',
};

export function getPermissionsForRole(role) {
  const normalized = (role || '').toLowerCase();
  const isOwner = normalized === WORKSPACE_ROLES.OWNER;
  const isAdmin = normalized === WORKSPACE_ROLES.ADMIN;
  const isMember = normalized === WORKSPACE_ROLES.MEMBER;

  return {
    role: normalized || null,
    isOwner,
    isAdmin,
    isMember,
    canViewWorkspace: isOwner || isAdmin || isMember,
    canManageWorkspaceSettings: isOwner || isAdmin,
    canDeleteWorkspace: isOwner,
    canTransferOwnership: isOwner,
    canManageBilling: isOwner,
    canManageMembers: isOwner || isAdmin,
    canInviteAdmin: isOwner,
    canInviteMember: isOwner || isAdmin,
    canCreateResearch: isOwner || isAdmin || isMember,
    canManageLeads: isOwner || isAdmin,
    canChangeMemberRole: (targetRole, isSelf = false) => {
      if (isSelf) return false;
      if (targetRole === WORKSPACE_ROLES.OWNER) return false;
      if (isOwner) return true;
      if (isAdmin) return targetRole === WORKSPACE_ROLES.MEMBER;
      return false;
    },
    canRemoveMember: (targetRole, isSelf = false) => {
      if (targetRole === WORKSPACE_ROLES.OWNER) return false;
      if (isSelf) return true; // non-owner can leave workspace
      if (isOwner) return true;
      if (isAdmin) return targetRole === WORKSPACE_ROLES.MEMBER;
      return false;
    },
  };
}

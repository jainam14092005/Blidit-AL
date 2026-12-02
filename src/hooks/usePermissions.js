import { useMemo } from 'react';
import { getPermissionsForRole } from '@/lib/permissions';

export function usePermissions(workspaceOrRole) {
  const role =
    typeof workspaceOrRole === 'string'
      ? workspaceOrRole
      : workspaceOrRole?.role || null;

  return useMemo(() => getPermissionsForRole(role), [role]);
}

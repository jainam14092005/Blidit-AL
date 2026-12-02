import { ChevronsUpDown, LogOut, Moon, Settings, Sun, User, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTheme } from '@/context/ThemeContext';
import { UserAvatar } from './UserAvatar';

export function AccountDropdown({
  user,
  profile,
  activeWorkspaceRole,
  onOpenSettings,
  onSignOut,
}) {
  const { effectiveTheme, toggleTheme } = useTheme();
  const displayName =
    profile?.full_name?.trim() ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Builder';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-surface)] p-2 text-left transition-colors hover:border-[#FFB000]/40 hover:bg-[var(--bildit-bg-hover)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FFB000]/45"
          aria-label="Account menu"
        >
          <UserAvatar profile={profile} user={user} className="h-8 w-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold text-[var(--bildit-text-primary)]">
                {displayName}
              </p>
              {activeWorkspaceRole && (
                <Badge variant="amber" className="px-1.5 py-0 text-[9px] uppercase">
                  {activeWorkspaceRole}
                </Badge>
              )}
            </div>
            <p className="truncate text-[11px] text-[var(--bildit-text-muted)]">
              {user?.email || profile?.email || ''}
            </p>
          </div>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--bildit-text-muted)]" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="text-xs font-semibold text-[var(--bildit-text-primary)]">{displayName}</p>
          <p className="truncate text-[11px] text-[var(--bildit-text-muted)]">{user?.email || ''}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onOpenSettings('profile')}>
          <User className="h-4 w-4" />
          My Profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onOpenSettings('members')}>
          <Users className="h-4 w-4" />
          Team Members
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onOpenSettings('workspace')}>
          <Settings className="h-4 w-4" />
          Settings &amp; Workspace
        </DropdownMenuItem>
        <DropdownMenuItem onClick={toggleTheme}>
          {effectiveTheme === 'dark' ? (
            <>
              <Sun className="h-4 w-4 text-[#FFB000]" />
              Switch to Light Theme
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 text-[#FFB000]" />
              Switch to Dark Theme
            </>
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onSignOut}
          className="text-red-400 focus:text-red-300"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

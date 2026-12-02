import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, getInitials } from '@/lib/utils';

export function WorkspaceSwitcher({
  workspaces = [],
  activeWorkspace,
  loading = false,
  collapsed = false,
  onSelectWorkspace,
  onOpenCreateWorkspace,
}) {
  if (loading) {
    return <Skeleton className="h-10 w-full rounded-xl" />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex w-full items-center gap-2.5 rounded-xl border border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-surface)] px-2.5 py-2 text-left transition-colors hover:border-[#FFB000]/40 hover:bg-[var(--bildit-bg-hover)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FFB000]/45',
            collapsed && 'justify-center px-0',
          )}
          aria-label="Switch workspace"
        >
          {activeWorkspace?.logo_url ? (
            <img
              src={activeWorkspace.logo_url}
              alt={activeWorkspace.name}
              className="h-7 w-7 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#FFC233] to-[#FFB000] text-xs font-bold text-[#073B50]">
              {getInitials(activeWorkspace?.name, 'W')}
            </div>
          )}

          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--bildit-text-primary)]">
                  {activeWorkspace?.name || 'Select Workspace'}
                </p>
                <p className="truncate text-[10px] uppercase tracking-wider text-[var(--bildit-text-muted)]">
                  {activeWorkspace?.role || 'Workspace'}
                </p>
              </div>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--bildit-text-muted)]" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.map((ws) => (
          <DropdownMenuItem
            key={ws.id}
            onClick={() => onSelectWorkspace(ws.id)}
            className="justify-between"
          >
            <div className="flex min-w-0 items-center gap-2">
              {ws.logo_url ? (
                <img
                  src={ws.logo_url}
                  alt={ws.name}
                  className="h-6 w-6 shrink-0 rounded-md object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-[10px] font-bold text-[#FFB000]">
                  {getInitials(ws.name, 'W')}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-medium">{ws.name}</p>
                <p className="text-[10px] uppercase text-[#9BA9B5]">{ws.role}</p>
              </div>
            </div>
            {ws.id === activeWorkspace?.id && (
              <Check className="h-4 w-4 shrink-0 text-[#FFB000]" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onOpenCreateWorkspace}
          className="text-[#FFB000] focus:text-[#FFC233]"
        >
          <Plus className="h-4 w-4" />
          Create Workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

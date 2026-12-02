import { useMemo, useState } from 'react';
import {
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { AccountDropdown } from '@/components/common/AccountDropdown';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { WorkspaceSwitcher } from '@/components/workspace/WorkspaceSwitcher';
import { cn, groupConversationsByDate } from '@/lib/utils';

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  workspaces,
  activeWorkspace,
  loadingWorkspaces,
  onSelectWorkspace,
  onOpenCreateWorkspace,
  conversations,
  activeConversationId,
  loadingConversations,
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onDeleteConversation,
  user,
  profile,
  onOpenSettings,
  onSignOut,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingConv, setRenamingConv] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const groupedConversations = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations],
  );

  const openRenameDialog = (conv, e) => {
    e.stopPropagation();
    setRenamingConv(conv);
    setRenameValue(conv.title);
  };

  const handleConfirmRename = async (e) => {
    e.preventDefault();
    if (!renamingConv || !renameValue.trim()) return;
    setSavingRename(true);
    try {
      await onRenameConversation(renamingConv.id, renameValue.trim());
      setRenamingConv(null);
    } finally {
      setSavingRename(false);
    }
  };

  const handleSelectConv = (id) => {
    onSelectConversation(id);
    onCloseMobile?.();
  };

  const handleNewChat = () => {
    onNewConversation();
    onCloseMobile?.();
  };

  const sidebarBody = (isMobileDrawer = false) => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col bg-[var(--bildit-bg-sidebar)] text-[var(--bildit-text-primary)] border-r border-[var(--bildit-border-subtle)]">
        {/* Top Brand + Collapse Row */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-[var(--bildit-border-subtle)] px-3',
            isCollapsed ? 'justify-center' : 'justify-between',
          )}
        >
          {!isCollapsed && <BrandLogo size="sm" />}

          {isMobileDrawer ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onCloseMobile}
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </Button>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={onToggleCollapse}
                  aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                  {isCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4 text-[#FFB000]" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Workspace Switcher */}
        <div className="p-3 pb-2">
          <WorkspaceSwitcher
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            loading={loadingWorkspaces}
            collapsed={isCollapsed}
            onSelectWorkspace={(wsId) => {
              onSelectWorkspace(wsId);
              onCloseMobile?.();
            }}
            onOpenCreateWorkspace={() => {
              onOpenCreateWorkspace();
              onCloseMobile?.();
            }}
          />
        </div>

        {/* New Conversation Button */}
        <div className="px-3 pb-2">
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={handleNewChat}
                  className="w-full px-0"
                  size="icon"
                  aria-label="New conversation"
                >
                  <SquarePen className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">New Conversation</TooltipContent>
            </Tooltip>
          ) : (
            <Button
              onClick={handleNewChat}
              className="w-full justify-between"
              size="default"
            >
              <span className="inline-flex items-center gap-2">
                <SquarePen className="h-4 w-4" />
                New Conversation
              </span>
              <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#0B1117]/80 sm:inline-block">
                ⌘K
              </kbd>
            </Button>
          )}
        </div>

        {/* Search Conversations */}
        {!isCollapsed && (
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="h-8 bg-[#0B1117] pl-8 text-xs"
                aria-label="Search conversations"
              />
            </div>
          </div>
        )}

        {/* Conversation History List */}
        <ScrollArea className="flex-1 px-2 py-1">
          {loadingConversations ? (
            <div className="space-y-2 px-1 py-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-4/5" />
            </div>
          ) : groupedConversations.length === 0 ? (
            !isCollapsed && (
              <div className="px-3 py-8 text-center">
                <MessageSquare className="mx-auto mb-2 h-6 w-6 text-slate-600" />
                <p className="text-xs font-medium text-slate-400">
                  {searchQuery ? 'No matching chats' : 'No conversations yet'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Start a new conversation to ask BILDIT AI anything.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-4 py-1">
              {groupedConversations.map(([groupLabel, items]) => (
                <div key={groupLabel} className="space-y-1">
                  {!isCollapsed && (
                    <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {groupLabel}
                    </p>
                  )}
                  {items.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    return isCollapsed ? (
                      <Tooltip key={conv.id}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => handleSelectConv(conv.id)}
                            className={cn(
                              'mx-auto flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer',
                              isActive
                                ? 'bg-[#FFB000]/15 text-[#FFB000] border border-[#FFB000]/30'
                                : 'text-slate-400 hover:bg-[#151E27] hover:text-slate-100',
                            )}
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="right">{conv.title}</TooltipContent>
                      </Tooltip>
                    ) : (
                      <div
                        key={conv.id}
                        className={cn(
                          'group relative flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer',
                          isActive
                            ? 'bg-[#151E27] text-white border border-[#FFB000]/30'
                            : 'text-slate-300 hover:bg-[#0F172A] hover:text-white border border-transparent',
                        )}
                        onClick={() => handleSelectConv(conv.id)}
                      >
                        <MessageSquare
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isActive ? 'text-[#FFB000]' : 'text-slate-500',
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium">
                          {conv.title}
                        </span>
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => openRenameDialog(conv, e)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                            aria-label={`Rename ${conv.title}`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteConversation(conv.id);
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                            aria-label={`Delete ${conv.title}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Bottom Profile + Settings + Logout */}
        <div className="border-t border-slate-800/80 p-3">
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onOpenSettings('profile')}
                    aria-label="User settings"
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Settings</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={onSignOut}
                    aria-label="Sign out"
                  >
                    <LogOut className="h-4 w-4 text-slate-400" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Sign out</TooltipContent>
              </Tooltip>
            </div>
          ) : (
            <AccountDropdown
              user={user}
              profile={profile}
              activeWorkspaceRole={activeWorkspace?.role}
              onOpenSettings={(tab) => {
                onOpenSettings(tab);
                onCloseMobile?.();
              }}
              onSignOut={onSignOut}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <TooltipProvider delayDuration={200}>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 transition-[width] duration-200 ease-out h-full',
          collapsed ? 'w-[70px]' : 'w-[276px]',
        )}
      >
        {sidebarBody(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl">
            {sidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Rename Conversation Dialog */}
      <Dialog
        open={Boolean(renamingConv)}
        onOpenChange={(open) => !open && setRenamingConv(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Conversation</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleConfirmRename} className="space-y-4">
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Conversation title"
              maxLength={200}
              autoFocus
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenamingConv(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingRename || !renameValue.trim()}
              >
                {savingRename ? 'Saving...' : 'Save Title'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}

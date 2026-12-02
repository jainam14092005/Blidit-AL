import { Menu, Moon, Plus, Settings2, Sparkles, Sun } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTheme } from '@/context/ThemeContext';
import { AVAILABLE_MODELS } from '@/lib/constants';

export function ChatHeader({
  onOpenMobileSidebar,
  activeWorkspace,
  activeConversation,
  selectedModel,
  onSelectModel,
  isStreaming,
  onNewConversation,
  onOpenSettings,
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-canvas)]/85 px-3 backdrop-blur-xl sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          onClick={onOpenMobileSidebar}
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="flex min-w-0 items-center gap-2">
          {activeWorkspace && (
            <Badge
              variant="secondary"
              className="hidden max-w-[160px] truncate sm:inline-flex"
            >
              {activeWorkspace.name}
            </Badge>
          )}
          <span className="hidden text-[var(--bildit-text-muted)] sm:inline">/</span>
          <h1 className="truncate text-sm font-semibold text-[var(--bildit-text-primary)]">
            {activeConversation?.title || 'New Conversation'}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Select
          value={selectedModel}
          onValueChange={onSelectModel}
          disabled={isStreaming}
        >
          <SelectTrigger
            className="h-8 w-[160px] rounded-lg border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-surface)] px-2.5 text-xs sm:w-[195px]"
            aria-label="Select AI model"
          >
            <div className="flex items-center gap-1.5 truncate">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FFB000]" />
              <SelectValue placeholder="Choose model" />
            </div>
          </SelectTrigger>
          <SelectContent align="end">
            {AVAILABLE_MODELS.map((model) => (
              <SelectItem key={model.id} value={model.id}>
                <div className="flex items-center gap-2">
                  <span>{model.label}</span>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                    {model.badge}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={onNewConversation}
          title="New conversation"
          aria-label="New conversation"
          className="hidden sm:inline-flex"
        >
          <Plus className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-[#073B50]" />
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Open settings"
        >
          <Settings2 className="h-4 w-4 text-[var(--bildit-text-muted)]" />
        </Button>
      </div>
    </header>
  );
}

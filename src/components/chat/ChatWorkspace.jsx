import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Building2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChatComposer } from './ChatComposer';
import { ChatHeader } from './ChatHeader';
import { EmptyChatState } from './EmptyChatState';
import { MessageBubble } from './MessageBubble';

export function ChatWorkspace({
  onOpenMobileSidebar,
  activeWorkspace,
  loadingWorkspaces,
  onOpenCreateWorkspace,
  activeConversation,
  messages,
  loadingMessages,
  selectedModel,
  onSelectModel,
  isStreaming,
  chatError,
  onDismissError,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
  onNewConversation,
  onOpenSettings,
  userName,
}) {
  const scrollContainerRef = useRef(null);
  const bottomAnchorRef = useRef(null);
  const [prefillText, setPrefillText] = useState('');

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom < 220 || isStreaming) {
      bottomAnchorRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages, isStreaming]);

  const latestAssistantId = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant')?.id;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[var(--bildit-bg-canvas)] text-[var(--bildit-text-primary)] bildit-ambient-glow">
      <ChatHeader
        onOpenMobileSidebar={onOpenMobileSidebar}
        activeWorkspace={activeWorkspace}
        activeConversation={activeConversation}
        selectedModel={selectedModel}
        onSelectModel={onSelectModel}
        isStreaming={isStreaming}
        onNewConversation={onNewConversation}
        onOpenSettings={onOpenSettings}
      />

      {chatError && (
        <div className="mx-auto mt-3 w-full max-w-3xl px-4">
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{chatError}</span>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="rounded p-1 text-red-300 hover:bg-red-500/20 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Scrollable Viewport */}
      <div
        ref={scrollContainerRef}
        className="flex flex-1 flex-col overflow-y-auto"
      >
        {!loadingWorkspaces && !activeWorkspace ? (
          <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Building2 className="h-6 w-6" />
            </div>
            <h2
              className="text-xl font-bold text-slate-50"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Create your first workspace
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Workspaces keep your AI conversations, team members, and settings organized.
            </p>
            <Button className="mt-5" onClick={onOpenCreateWorkspace}>
              Create Workspace
            </Button>
          </div>
        ) : loadingMessages ? (
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
            <div className="flex justify-end">
              <Skeleton className="h-14 w-2/3 rounded-2xl" />
            </div>
            <div className="flex items-start gap-3">
              <Skeleton className="h-8 w-8 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <EmptyChatState
            activeWorkspace={activeWorkspace}
            onSelectPrompt={(prompt) => {
              onSendMessage(prompt);
            }}
          />
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                userName={userName}
                isLatestAssistant={msg.id === latestAssistantId}
                isStreamingGlobal={isStreaming}
                onRegenerate={msg.role === 'assistant' ? onRegenerate : undefined}
              />
            ))}
            <div ref={bottomAnchorRef} className="h-2" />
          </div>
        )}
      </div>

      <ChatComposer
        onSend={onSendMessage}
        onStop={onStopGeneration}
        isStreaming={isStreaming}
        disabled={!activeWorkspace}
        selectedModel={selectedModel}
        activeWorkspaceName={activeWorkspace?.name}
        prefillText={prefillText}
        onPrefillConsumed={() => setPrefillText('')}
      />
    </div>
  );
}

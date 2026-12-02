import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ChatComposer({
  onSend,
  onStop,
  isStreaming,
  disabled,
  selectedModel,
  activeWorkspaceName,
  prefillText,
  onPrefillConsumed,
}) {
  const [input, setInput] = useState('');
  const textareaRef = useRef(null);

  useEffect(() => {
    if (prefillText) {
      setInput(prefillText);
      onPrefillConsumed?.();
      textareaRef.current?.focus();
    }
  }, [prefillText, onPrefillConsumed]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming || disabled) return;
    setInput('');
    await onSend(trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="shrink-0 bg-gradient-to-t from-[var(--bildit-bg-canvas)] via-[var(--bildit-bg-canvas)]/95 to-transparent px-3 pb-4 pt-2 sm:px-6 sm:pb-6">
      <div className="mx-auto max-w-3xl">
        <div
          className={cn(
            'relative rounded-2xl border bg-[var(--bildit-bg-surface)] p-2.5 shadow-xl shadow-black/25 transition-colors',
            isStreaming
              ? 'border-[#FFB000]/50'
              : 'border-[var(--bildit-border-subtle)] focus-within:border-[#FFB000]/70',
          )}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              disabled
                ? 'Select or create a workspace to start chatting...'
                : 'Ask BILDIT AI anything...'
            }
            aria-label="Message input"
            className="max-h-[200px] min-h-[44px] w-full resize-none bg-transparent px-2.5 py-2 text-sm text-[var(--bildit-text-primary)] placeholder:text-[var(--bildit-text-muted)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          <div className="mt-1.5 flex items-center justify-between gap-2 px-1.5">
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#070B14] px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {selectedModel}
              </span>
              {activeWorkspaceName && (
                <span className="hidden sm:inline truncate max-w-[180px]">
                  · {activeWorkspaceName}
                </span>
              )}
              <span className="hidden md:inline text-slate-600">
                · Shift+Enter for new line
              </span>
            </div>

            {isStreaming ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onStop}
                className="h-8 gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 hover:text-amber-200"
                aria-label="Stop generating"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </Button>
            ) : (
              <Button
                type="button"
                size="icon-sm"
                onClick={handleSubmit}
                disabled={!input.trim() || disabled}
                aria-label="Send message"
                className="h-8 w-8 rounded-xl"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-500">
          BILDIT AI persists conversations securely in PostgreSQL. Verify critical outputs.
        </p>
      </div>
    </div>
  );
}

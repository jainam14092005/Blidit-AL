import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AlertTriangle, Check, Copy, RefreshCw, Sparkles, Square } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { cn, formatRelativeDate, getInitials } from '@/lib/utils';

function CodeBlock({ className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const isBlock = Boolean(match) || String(children).includes('\n');

  if (!isBlock) {
    return (
      <code
        className="rounded-md border border-slate-700/70 bg-[#111A2E] px-1.5 py-0.5 font-mono text-[13px] text-amber-300"
        {...props}
      >
        {children}
      </code>
    );
  }

  const codeText = String(children).replace(/\n$/, '');
  const language = match?.[1] || 'code';

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-800 bg-[#050811]">
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#0B1120] px-3.5 py-1.5 text-[11px] text-slate-400">
        <span className="font-mono uppercase tracking-wider text-slate-300">
          {language}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-slate-100">
        <code className={cn('font-mono', className)} {...props}>
          {codeText}
        </code>
      </pre>
    </div>
  );
}

export function MessageBubble({
  message,
  userName,
  isLatestAssistant,
  isStreamingGlobal,
  onRegenerate,
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const isUser = message.role === 'user';
  const isStreamingThis = message.status === 'streaming';

  const handleCopy = async () => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  if (isUser) {
    return (
      <div className="group flex justify-end gap-3">
        <div className="flex max-w-[85%] flex-col items-end gap-1 sm:max-w-[75%]">
          <div className="rounded-2xl rounded-tr-sm border border-[#073B50]/50 bg-[#073B50] px-4 py-3 text-sm leading-relaxed text-white shadow-sm">
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          </div>
          <div className="flex items-center gap-2 px-1 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="text-[11px] text-slate-500">
              {formatRelativeDate(message.created_at)}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              aria-label="Copy message"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            </button>
          </div>
        </div>
        <Avatar className="mt-0.5 h-8 w-8 shrink-0">
          <AvatarFallback>{getInitials(userName, 'U')}</AvatarFallback>
        </Avatar>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-3.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#FFB000]/40 bg-gradient-to-br from-[#FFB000]/20 to-[#073B50] text-[#FFB000] shadow-sm">
        <Sparkles className={cn('h-4 w-4', isStreamingThis && 'animate-pulse')} />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--bildit-text-primary)]">BILDIT AI</span>
          {message.model && (
            <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              {message.model}
            </span>
          )}
          {message.status === 'stopped' && (
            <Badge variant="outline" className="gap-1 border-amber-500/30 text-[10px] text-amber-300">
              <Square className="h-2.5 w-2.5 fill-current" />
              Stopped
            </Badge>
          )}
          {message.status === 'error' && (
            <Badge variant="destructive" className="gap-1 text-[10px]">
              <AlertTriangle className="h-2.5 w-2.5" />
              Error
            </Badge>
          )}
        </div>

        <div className="bildit-prose break-words">
          {message.content ? (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code: CodeBlock,
              }}
            >
              {message.content}
            </ReactMarkdown>
          ) : isStreamingThis ? (
            <div className="flex items-center gap-2 py-1 text-sm text-slate-400">
              <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-amber-400 [animation-delay:-0.3s]" />
              <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-amber-400 [animation-delay:-0.15s]" />
              <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-amber-400" />
              <span className="text-xs text-slate-400">Thinking...</span>
            </div>
          ) : null}

          {isStreamingThis && message.content && (
            <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-amber-400 align-middle" />
          )}
        </div>

        {!isStreamingThis && (
          <div
            className={cn(
              'flex items-center gap-1 pt-0.5 transition-opacity',
              isLatestAssistant
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100',
            )}
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              className="h-7 gap-1.5 px-2 text-xs text-slate-400 hover:text-slate-100"
              aria-label="Copy response"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </Button>

            {onRegenerate && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onRegenerate(message.id)}
                disabled={isStreamingGlobal}
                className="h-7 gap-1.5 px-2 text-xs text-slate-400 hover:text-amber-300"
                aria-label="Regenerate response"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </Button>
            )}

            <span className="ml-1 text-[11px] text-slate-600">
              {formatRelativeDate(message.created_at)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

import { ArrowUpRight, Sparkles } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { BRAND_TAGLINE, PROMPT_STARTERS } from '@/lib/constants';

export function EmptyChatState({ activeWorkspace, onSelectPrompt }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-4 rounded-2xl border border-[#FFB000]/25 bg-[var(--bildit-bg-surface)] p-3.5 shadow-xl shadow-black/30">
          <BrandLogo collapsed size="lg" />
        </div>

        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#FFB000]/30 bg-[#FFB000]/10 px-3 py-1 text-[11px] font-medium text-amber-400">
          <Sparkles className="h-3 w-3" />
          {activeWorkspace?.name ? `${activeWorkspace.name} · Ready` : 'BILDIT AI Ready'}
        </div>

        <h2
          className="text-2xl font-bold tracking-tight text-[var(--bildit-text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          What are we building today?
        </h2>
        <p className="mt-1 text-xs font-medium tracking-wide text-[#FFB000]">
          {BRAND_TAGLINE}
        </p>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--bildit-text-muted)]">
          Start a research conversation, plan market discovery, or evaluate digital opportunities.
          Every thread is isolated and persisted in your workspace.
        </p>
      </div>

      <div className="grid w-full gap-3 sm:grid-cols-2">
        {PROMPT_STARTERS.map((starter) => (
          <button
            key={starter.title}
            type="button"
            onClick={() => onSelectPrompt(starter.prompt)}
            className="group flex flex-col justify-between rounded-2xl border border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-surface)]/85 p-4 text-left transition-all duration-150 hover:border-[#FFB000]/45 hover:bg-[var(--bildit-bg-elevated)] hover:shadow-lg hover:shadow-black/25 cursor-pointer"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--bildit-text-primary)] group-hover:text-[#FFB000] transition-colors">
                  {starter.title}
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--bildit-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FFB000]" />
              </div>
              <p className="mt-1 text-xs text-[var(--bildit-text-muted)]">{starter.subtitle}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

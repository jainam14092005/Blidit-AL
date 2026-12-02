import { cn } from '@/lib/utils';

export function BrandLogo({ collapsed = false, size = 'md', className }) {
  const sizes = {
    sm: { icon: 'h-7 w-7', text: 'text-base' },
    md: { icon: 'h-8 w-8', text: 'text-lg' },
    lg: { icon: 'h-11 w-11', text: 'text-2xl' },
  };
  const current = sizes[size] || sizes.md;

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <img
        src="/bildit-logo.svg"
        alt="BILDIT AI Logo"
        className={cn(
          current.icon,
          'shrink-0 rounded-xl shadow-sm shadow-[#073B50]/25 ring-1 ring-[#FFB000]/30',
        )}
      />
      {!collapsed && (
        <div className="flex items-baseline gap-1.5">
          <span
            className={cn(
              current.text,
              'font-bold tracking-tight text-[var(--bildit-text-primary)]',
            )}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            BILDIT
          </span>
          <span className="rounded-md border border-[#FFB000]/40 bg-[#FFB000]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#FFB000]">
            AI
          </span>
        </div>
      )}
    </div>
  );
}

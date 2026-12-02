import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#FFB000]/35 bg-[#FFB000]/15 text-[#FFC233]',
        amber: 'border-[#FFB000]/35 bg-[#FFB000]/15 text-[#FFB000]',
        secondary: 'border-[var(--bildit-border-strong)] bg-[#073B50]/70 text-slate-100',
        outline: 'border-[var(--bildit-border-strong)] text-[var(--bildit-text-secondary)]',
        success: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
        destructive: 'border-red-500/30 bg-red-500/15 text-red-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

function Badge({ className, variant, ...props }) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };

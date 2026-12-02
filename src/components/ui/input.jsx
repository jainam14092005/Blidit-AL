import * as React from 'react';
import { cn } from '@/lib/utils';

const Input = React.forwardRef(({ className, type = 'text', ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-lg border border-[var(--bildit-border-strong)] bg-[var(--bildit-bg-canvas)] px-3 py-2 text-sm text-[var(--bildit-text-primary)] placeholder:text-[var(--bildit-text-muted)] transition-colors focus-visible:outline-none focus-visible:border-[#FFB000]/80 focus-visible:ring-2 focus-visible:ring-[#FFB000]/25 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export { Input };

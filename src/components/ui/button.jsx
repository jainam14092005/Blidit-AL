import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB000]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bildit-bg-canvas)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[#FFB000] text-[#073B50] font-semibold shadow-sm shadow-[#FFB000]/25 hover:bg-[#FFC233] active:scale-[0.99]',
        destructive:
          'bg-red-600/90 text-white hover:bg-red-500 shadow-sm',
        outline:
          'border border-[var(--bildit-border-strong)] bg-[var(--bildit-bg-surface)] text-[var(--bildit-text-primary)] hover:bg-[var(--bildit-bg-hover)] hover:border-[#FFB000]/45',
        secondary:
          'bg-[#073B50] text-white hover:bg-[#0A4E69] border border-[#0D6284]/60',
        ghost:
          'text-[var(--bildit-text-secondary)] hover:bg-[var(--bildit-bg-hover)]/80 hover:text-[var(--bildit-text-primary)]',
        link: 'text-[#FFB000] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-xl px-6 text-base',
        icon: 'h-9 w-9',
        'icon-sm': 'h-8 w-8 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };

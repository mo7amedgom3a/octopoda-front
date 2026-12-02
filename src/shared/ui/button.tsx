import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/shared/lib/utils'
import { Slot } from 'radix-ui'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-sm font-medium whitespace-nowrap transition-colors duration-(--duration-fast) ease-(--ease-out) outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /** The one filled button per view (README §2.1). */
        default: 'bg-primary text-primary-foreground shadow-1 hover:bg-primary/90',
        /** Outlined red, never filled (README §4). */
        destructive:
          'border border-diff-removed/40 bg-surface text-diff-removed-fg hover:bg-diff-removed-bg focus-visible:ring-destructive/30',
        outline: 'border border-border bg-surface text-ink hover:bg-muted',
        secondary: 'bg-muted text-ink hover:bg-border',
        ghost: 'text-ink-2 hover:bg-muted hover:text-ink',
        link: 'text-ink underline-offset-4 hover:underline',
      },
      size: {
        /** Page default (14px). */
        default: 'h-8 px-3.5 text-base has-[>svg]:px-3',
        /** Studio default (13px). */
        sm: 'h-7 gap-1.5 px-2.5 text-sm has-[>svg]:px-2',
        xs: "h-6 gap-1 px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        lg: 'h-10 px-5 text-base has-[>svg]:px-4',
        icon: 'size-8',
        'icon-xs': "size-6 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-7',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

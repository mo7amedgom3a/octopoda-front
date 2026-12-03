import { cn } from '@/shared/lib/utils'
import { formatCents, formatCentsShort } from './format'

/** `$184.20/mo` in tabular figures. */
export function CostValue({
  cents,
  currency = 'USD',
  period = '/mo',
  short = false,
  className,
}: {
  cents: number
  currency?: string
  period?: string | null
  /** Compact above $10k (`$18.4K`), for headlines. */
  short?: boolean
  className?: string
}) {
  return (
    <span
      className={cn('tabular', className)}
      title={short ? formatCents(cents, currency) : undefined}
    >
      {(short ? formatCentsShort : formatCents)(cents, currency)}
      {period && <span className={cn('text-ink-3', short && 'text-sm font-normal')}>{period}</span>}
    </span>
  )
}

/** `+$12.40/mo` chip: up is amber (changed), down is green, zero is neutral. Glyph always shown. */
export function CostDelta({
  cents,
  currency = 'USD',
  className,
}: {
  cents: number
  currency?: string
  className?: string
}) {
  const tone =
    cents > 0
      ? 'bg-diff-changed-bg text-diff-changed-fg'
      : cents < 0
        ? 'bg-diff-added-bg text-diff-added-fg'
        : 'bg-muted text-ink-3'
  const glyph = cents > 0 ? '+' : cents < 0 ? '−' : '±'
  return (
    <span
      className={cn(
        'text-2xs tabular inline-flex h-5 items-center rounded-full px-2 font-medium',
        tone,
        className,
      )}
    >
      {glyph}
      {formatCents(Math.abs(cents), currency)}/mo
    </span>
  )
}

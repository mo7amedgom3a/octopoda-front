import { ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

/** "23 of 25 mapped · 2 kept as generic", the coverage bar and the redaction note. No data fetching. */
export function CoverageSummary({
  supported,
  generic,
  total,
  redactionCount = 0,
  action,
  children,
}: {
  supported: number
  generic: number
  total: number
  redactionCount?: number
  /** Right-aligned next step (Review proposal…). */
  action?: ReactNode
  /** Extra notes under the bar. */
  children?: ReactNode
}) {
  const pct = (n: number) => (total ? `${(n / total) * 100}%` : '0%')
  return (
    <section className="space-y-3" aria-label="Coverage">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-md">
          <span className="tabular font-semibold">{supported}</span> of{' '}
          <span className="tabular">{total}</span> resources mapped to catalog components
          {generic > 0 && (
            <span className="text-ink-3">
              {' '}
              · <span className="tabular">{generic}</span> kept as generic
            </span>
          )}
        </p>
        {action}
      </div>
      <div
        className="bg-sunken flex h-2 overflow-hidden rounded-full"
        role="img"
        aria-label={`${supported} mapped, ${generic} generic, of ${total}`}
      >
        <div className="bg-ink" style={{ width: pct(supported) }} />
        <div className="bg-ink-4" style={{ width: pct(generic) }} />
      </div>
      {children}
      {redactionCount > 0 && (
        <p className="text-ink-2 flex items-center gap-1.5 text-sm">
          <ShieldCheck className="text-ink-3 size-4" aria-hidden />
          {`Removed ${redactionCount} secret ${redactionCount === 1 ? 'value' : 'values'} `}before
          anything was stored.
        </p>
      )}
    </section>
  )
}

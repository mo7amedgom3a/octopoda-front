import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'

/**
 * Headline number (dataviz: "is it even a chart?"). Label, one value, an optional delta chip and
 * a hint line. Tiles sit in a row; they are the only card-like surface on a dashboard.
 */
export function StatTile({
  label,
  value,
  delta,
  hint,
  icon,
  className,
}: {
  label: string
  value: ReactNode
  delta?: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn('bg-surface flex min-w-0 flex-col gap-1.5 rounded-lg border p-4', className)}
    >
      <div className="text-ink-3 flex items-center gap-1.5 text-xs font-medium">
        {icon}
        {label}
      </div>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="tabular text-xl font-semibold tracking-tight">{value}</span>
        {delta}
      </div>
      {hint && <div className="text-ink-3 truncate text-xs">{hint}</div>}
    </div>
  )
}

/** A responsive row of stat tiles. */
export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
}

import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'

/** Titled chart surface: title, optional caption and actions, then the plot. No nesting. */
export function ChartFrame({
  title,
  caption,
  actions,
  children,
  className,
}: {
  title: string
  caption?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      aria-label={title}
      className={cn('bg-surface flex min-w-0 flex-col gap-3 rounded-lg border p-4', className)}
    >
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium">{title}</h3>
          {caption && <p className="text-ink-3 mt-0.5 text-xs">{caption}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  )
}

/** Tooltip body shared by charts: text inks only, a color swatch carries identity. */
export function TooltipCard({
  title,
  rows,
}: {
  title?: ReactNode
  rows: { label: ReactNode; value: ReactNode; color?: string }[]
}) {
  return (
    <div className="bg-popover text-popover-foreground shadow-2 min-w-36 rounded-md border px-2.5 py-2 text-xs">
      {title && <div className="text-ink-2 mb-1 font-medium">{title}</div>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          {r.color && (
            <span className="size-2 shrink-0 rounded-[2px]" style={{ background: r.color }} />
          )}
          <span className="text-ink-2 flex-1 truncate">{r.label}</span>
          <span className="tabular font-medium">{r.value}</span>
        </div>
      ))}
    </div>
  )
}

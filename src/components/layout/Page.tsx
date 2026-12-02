import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'

/**
 * Pages (workspace, evidence, versions, settings): one centered column, max 1120px, a title,
 * then one toolbar row, then content. 14px base. No nested cards (README §7).
 */
export function Page({
  title,
  description,
  actions,
  toolbar,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  /** Right side of the title row: the page's one primary action, plus secondary ones. */
  actions?: ReactNode
  toolbar?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className="h-full overflow-auto">
      <div className={cn('mx-auto w-full max-w-[1120px] px-6 py-8 text-base', className)}>
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
            {description && <p className="text-ink-3">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
        {toolbar && <div className="mb-4 flex flex-wrap items-center gap-2">{toolbar}</div>}
        {children}
      </div>
    </div>
  )
}

/** A titled group inside a Page (no card chrome). */
export function PageSection({
  title,
  actions,
  children,
  className,
}: {
  title: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('mt-8 first:mt-0', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-md font-medium">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

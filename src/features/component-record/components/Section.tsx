import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'

/** A titled block in the inspector (no card chrome; hairline separators). */
export function Section({
  title,
  actions,
  children,
  className,
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('border-t px-3 py-3 first:border-t-0', className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-2xs text-ink-3 font-medium tracking-[0.3px] uppercase">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  )
}

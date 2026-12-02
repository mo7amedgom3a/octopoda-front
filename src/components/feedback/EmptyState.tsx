import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'

/** Icon, one sentence, one action (README §8–9). */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-16 text-center',
        className,
      )}
    >
      {Icon && (
        <span className="bg-muted text-ink-3 grid size-10 place-items-center rounded-lg">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <div className="max-w-sm space-y-1">
        <p className="text-md text-ink font-medium">{title}</p>
        {description && <p className="text-ink-3 text-base">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  )
}

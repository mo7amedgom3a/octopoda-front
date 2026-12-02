import { cn } from '@/shared/lib/utils'

import { SEVERITY, type SeverityLevel, SYNC, type SyncStatus } from './styles'

type Props =
  | { kind: 'severity'; value: string; count?: number; className?: string }
  | { kind: 'sync'; value: string; count?: number; className?: string }

/** Severity or sync status: always icon + word + color (README §4). Unknown values render as info / idle. */
export function StatusBadge({ kind, value, count, className }: Props) {
  const style =
    kind === 'severity'
      ? (SEVERITY[value as SeverityLevel] ?? SEVERITY.info)
      : (SYNC[value as SyncStatus] ?? SYNC.idle)
  const Icon = style.icon
  return (
    <span
      className={cn(
        'text-2xs inline-flex h-5 items-center gap-1 rounded-full px-2 font-medium whitespace-nowrap',
        style.chip,
        className,
      )}
    >
      <Icon className={cn('size-3', kind === 'sync' && style.tone)} aria-hidden />
      {style.label}
      {count !== undefined && <span className="tabular">{count}</span>}
    </span>
  )
}

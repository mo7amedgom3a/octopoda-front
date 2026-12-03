import { SEVERITY, type SeverityLevel } from '@/components/status/styles'
import { cn } from '@/shared/lib/utils'

import { SEVERITY_ORDER, type SeverityCounts } from './lib'

const FILL: Record<SeverityLevel, string> = {
  critical: 'bg-sev-critical',
  high: 'bg-sev-high',
  medium: 'bg-sev-medium',
  low: 'bg-sev-low',
  info: 'bg-sev-info',
}

/**
 * Stacked bar of findings by severity (status colors, never themed), 2px gaps between segments.
 * The legend always shows icon + word + count, so color is never alone.
 */
export function SeverityBar({
  counts,
  legend = true,
  onSelect,
  className,
}: {
  counts: SeverityCounts
  legend?: boolean
  onSelect?: (severity: SeverityLevel) => void
  className?: string
}) {
  const total = SEVERITY_ORDER.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div
        role="img"
        aria-label={SEVERITY_ORDER.map((s) => `${counts[s] ?? 0} ${s}`).join(', ')}
        className="bg-sunken flex h-2.5 gap-0.5 overflow-hidden rounded-full"
      >
        {total > 0 &&
          SEVERITY_ORDER.filter((s) => (counts[s] ?? 0) > 0).map((s) => (
            <span
              key={s}
              title={`${SEVERITY[s].label}: ${counts[s]}`}
              className={cn('h-full first:rounded-l-full last:rounded-r-full', FILL[s])}
              style={{ width: `${((counts[s] ?? 0) / total) * 100}%` }}
            />
          ))}
      </div>
      {legend && (
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {SEVERITY_ORDER.map((s) => {
            const Icon = SEVERITY[s].icon
            const Item = onSelect ? 'button' : 'span'
            return (
              <Item
                key={s}
                type={onSelect ? 'button' : undefined}
                onClick={onSelect ? () => onSelect(s) : undefined}
                className={cn(
                  'text-ink-2 inline-flex items-center gap-1 text-xs',
                  onSelect && 'hover:text-ink',
                  !(counts[s] ?? 0) && 'text-ink-4',
                )}
              >
                <Icon className={cn('size-3', SEVERITY[s].tone)} aria-hidden />
                {SEVERITY[s].label}
                <span className="tabular font-medium">{counts[s] ?? 0}</span>
              </Item>
            )
          })}
        </div>
      )}
    </div>
  )
}

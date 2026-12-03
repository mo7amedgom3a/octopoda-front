import { cn } from '@/shared/lib/utils'

import { foldOther, type BreakdownItem } from './lib'

/**
 * Horizontal bars for one measure across categories (magnitude, one series: one color, no legend).
 * Sorted descending, top `limit` plus an "Other" row. Every row is labelled with its value, so the
 * chart is readable without hover and doubles as its own table.
 */
export function BreakdownBar({
  items,
  format,
  limit = 6,
  empty = 'Nothing to show yet.',
}: {
  items: BreakdownItem[]
  format: (value: number) => string
  limit?: number
  empty?: string
}) {
  const rows = foldOther(items, limit)
  const max = Math.max(...rows.map((r) => r.value), 0)
  const total = items.reduce((sum, r) => sum + r.value, 0)
  if (!rows.length || total <= 0) return <p className="text-ink-3 text-xs">{empty}</p>
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => {
        const pct = max > 0 ? (r.value / max) * 100 : 0
        const share = total > 0 ? Math.round((r.value / total) * 100) : 0
        const Row = r.onSelect ? 'button' : 'div'
        return (
          <li key={r.key}>
            <Row
              type={r.onSelect ? 'button' : undefined}
              onClick={r.onSelect}
              title={`${r.label}: ${format(r.value)} (${share}%)`}
              className={cn(
                'group flex w-full flex-col gap-1 text-left text-xs',
                r.onSelect && 'hover:text-ink cursor-pointer',
              )}
            >
              <span className="flex items-baseline gap-2">
                <span className="text-ink-2 min-w-0 flex-1 truncate">{r.label}</span>
                <span className="tabular text-ink font-medium">{format(r.value)}</span>
                <span className="tabular text-ink-3 w-8 text-right">{share}%</span>
              </span>
              <span className="bg-sunken block h-1.5 w-full overflow-hidden rounded-full">
                <span
                  className={cn(
                    'block h-full rounded-full transition-[width]',
                    r.key === '__other' ? 'bg-ink-4' : 'bg-chart-1 group-hover:opacity-80',
                  )}
                  style={{ width: `${Math.max(pct, 1.5)}%` }}
                />
              </span>
            </Row>
          </li>
        )
      })}
    </ul>
  )
}

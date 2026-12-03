import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

import { TooltipCard } from './ChartFrame'
import { foldOther, type BreakdownItem } from './lib'

const SLOTS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6']

/**
 * Part-to-whole for at most five slices plus "Other" (categorical slots in fixed order, never
 * cycled). The legend beside it carries name, value and share, so it is readable without color.
 * Color follows the entity: pass `colorKeys` to pin slots to stable keys across filters.
 */
export function DonutChart({
  items,
  format,
  centerLabel,
  colorKeys,
}: {
  items: BreakdownItem[]
  format: (value: number) => string
  centerLabel?: string
  colorKeys?: string[]
}) {
  const rows = foldOther(items, 6)
  const total = rows.reduce((sum, r) => sum + r.value, 0)
  if (total <= 0) return <p className="text-ink-3 text-xs">Nothing to show yet.</p>
  const order = colorKeys ?? rows.map((r) => r.key)
  const color = (key: string) =>
    key === '__other'
      ? 'var(--ink-4)'
      : `var(${SLOTS[Math.max(order.indexOf(key), 0) % SLOTS.length]})`
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative size-32 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="value"
              nameKey="label"
              innerRadius="64%"
              outerRadius="100%"
              paddingAngle={rows.length > 1 ? 2 : 0}
              stroke="var(--surface)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {rows.map((r) => (
                <Cell key={r.key} fill={color(r.key)} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                const r = active ? (payload?.[0]?.payload as BreakdownItem | undefined) : undefined
                if (!r) return null
                return (
                  <TooltipCard
                    rows={[{ label: r.label, value: format(r.value), color: color(r.key) }]}
                  />
                )
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        {centerLabel && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <span className="tabular text-sm font-semibold">{centerLabel}</span>
          </div>
        )}
      </div>
      <ul className="flex min-w-44 flex-1 flex-col gap-1.5 text-xs">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ background: color(r.key) }}
            />
            <span className="text-ink-2 min-w-0 flex-1 truncate">{r.label}</span>
            <span className="tabular font-medium">{format(r.value)}</span>
            <span className="tabular text-ink-3 w-9 text-right">
              {Math.round((r.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

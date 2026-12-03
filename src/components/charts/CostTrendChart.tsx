import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { formatCents } from '@/components/data/format'

import { TooltipCard } from './ChartFrame'

export interface CostPoint {
  /** Version sequence number (x axis). */
  seq: number
  label?: string | null
  /** Monthly cost in cents, or null when that version has no estimate. */
  cents: number | null
}

/**
 * Monthly cost across versions: one 2px line, recessive grid, crosshair tooltip. Versions without
 * an estimate leave a gap rather than dropping to zero.
 */
export function CostTrendChart({
  points,
  currency = 'USD',
  height = 200,
}: {
  points: CostPoint[]
  currency?: string
  height?: number
}) {
  const priced = points.filter((p) => p.cents !== null)
  if (priced.length < 2) {
    return (
      <p className="text-ink-3 text-xs">
        The trend appears once two versions have a saved estimate. Run a scan to save one.
      </p>
    )
  }
  const short = (cents: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(cents / 100)
  return (
    <div style={{ height }} className="text-ink-3 w-full text-[11px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="seq"
            tickFormatter={(seq: number) => `v${seq}`}
            tickLine={false}
            axisLine={{ stroke: 'var(--border-strong)' }}
            tick={{ fill: 'var(--ink-3)' }}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={short}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--ink-3)' }}
            width={56}
          />
          <Tooltip
            cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1 }}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as CostPoint | undefined) : undefined
              if (!p) return null
              return (
                <TooltipCard
                  title={`v${p.seq}${p.label ? ` · ${p.label}` : ''}`}
                  rows={[
                    {
                      label: 'Monthly',
                      value: p.cents === null ? 'No estimate' : formatCents(p.cents, currency),
                      color: 'var(--chart-1)',
                    },
                  ]}
                />
              )
            }}
          />
          <Line
            type="monotone"
            dataKey="cents"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={{ r: 3, fill: 'var(--chart-1)', stroke: 'var(--surface)', strokeWidth: 2 }}
            activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

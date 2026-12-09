import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { TooltipCard } from '@/components/charts'
import { formatCents, formatCentsShort } from '@/components/data'
import type { LeverOut, RangeOut, SensitivityOut, TornadoOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'

import { leverText, sameValue } from '../lib/levers'

// --- breakdown: baseline vs scenario per service ------------------------------------------------

export interface BreakdownRow {
  key: string
  label: string
  baseline: number
  scenario: number
  onSelect?: () => void
}

/**
 * Paired bars per service: the saved architecture (recessive gray) and the scenario (series 1).
 * Every row carries both values and the delta as text, so the chart is its own table.
 */
export function ScenarioBreakdown({
  rows,
  currency = 'USD',
  limit = 8,
}: {
  rows: BreakdownRow[]
  currency?: string
  limit?: number
}) {
  const sorted = [...rows]
    .filter((r) => r.baseline > 0 || r.scenario > 0)
    .sort((a, b) => Math.max(b.baseline, b.scenario) - Math.max(a.baseline, a.scenario))
  const head = sorted.slice(0, limit)
  const rest = sorted.slice(limit)
  if (rest.length) {
    head.push({
      key: '__other',
      label: `Other (${rest.length})`,
      baseline: rest.reduce((n, r) => n + r.baseline, 0),
      scenario: rest.reduce((n, r) => n + r.scenario, 0),
    })
  }
  const max = Math.max(...head.map((r) => Math.max(r.baseline, r.scenario)), 0)
  if (!head.length || max <= 0) return <p className="text-ink-3 text-xs">Nothing priced yet.</p>
  const width = (v: number) => `${Math.max((v / max) * 100, v > 0 ? 1.5 : 0)}%`
  return (
    <div className="flex flex-col gap-3">
      <Legend
        items={[
          { label: 'Saved', className: 'bg-ink-4' },
          { label: 'Scenario', className: 'bg-chart-1' },
        ]}
      />
      <ul className="flex flex-col gap-2.5">
        {head.map((r) => {
          const delta = r.scenario - r.baseline
          const Row = r.onSelect ? 'button' : 'div'
          return (
            <li key={r.key}>
              <Row
                type={r.onSelect ? 'button' : undefined}
                onClick={r.onSelect}
                className={cn(
                  'flex w-full flex-col gap-1 text-left text-xs',
                  r.onSelect && 'hover:text-ink cursor-pointer',
                )}
                title={`${r.label}: ${formatCents(r.baseline, currency)} → ${formatCents(r.scenario, currency)}`}
              >
                <span className="flex items-baseline gap-2">
                  <span className="text-ink-2 min-w-0 flex-1 truncate">{r.label}</span>
                  <span className="tabular text-ink font-medium">
                    {formatCents(r.scenario, currency)}
                  </span>
                  <span className="tabular text-ink-3 w-24 text-right">
                    {delta === 0
                      ? '—'
                      : `${delta > 0 ? '+' : '−'}${formatCentsShort(Math.abs(delta), currency)}`}
                  </span>
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="bg-sunken block h-1 w-full overflow-hidden rounded-full">
                    <span
                      className="bg-ink-4 block h-full rounded-full"
                      style={{ width: width(r.baseline) }}
                    />
                  </span>
                  <span className="bg-sunken block h-1.5 w-full overflow-hidden rounded-full">
                    <span
                      className={cn(
                        'block h-full rounded-full transition-[width]',
                        r.key === '__other' ? 'bg-ink-3' : 'bg-chart-1',
                      )}
                      style={{ width: width(r.scenario) }}
                    />
                  </span>
                </span>
              </Row>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// --- sensitivity: total cost across one lever's values -------------------------------------------

/**
 * Monthly total at each value of one lever (everything else held at the scenario): one 2px line,
 * a ringed marker at the current value, crosshair tooltip with the service's own share. Clicking
 * a point sets the lever to it.
 */
export function SensitivityChart({
  curve,
  lever,
  currency = 'USD',
  height = 220,
  onPick,
}: {
  curve: SensitivityOut
  lever?: LeverOut
  currency?: string
  height?: number
  onPick?: (value: string | number | boolean) => void
}) {
  const kind = lever?.kind ?? 'number'
  const categorical = kind === 'enum' || kind === 'bool'
  const log = !categorical && Boolean(lever?.logScale)
  const data = curve.points.map((p, index) => ({
    index,
    x: categorical ? leverText({ kind, unit: '' }, p.value) : Number(p.value),
    value: p.value,
    total: p.totalCents,
    service: p.serviceCents,
    current: sameValue(p.value, curve.current),
  }))
  if (data.length < 2) return <p className="text-ink-3 text-xs">Not enough values to draw.</p>
  const unit = lever ? { kind, unit: lever.unit } : { kind, unit: '' }
  return (
    <div style={{ height }} className="text-ink-3 w-full text-[11px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 12, right: 12, bottom: 0, left: 0 }}
          onClick={(state) => {
            const point = data[Number(state.activeIndex)]
            if (point && onPick) onPick(point.value as string | number | boolean)
          }}
          className={onPick ? 'cursor-pointer' : undefined}
        >
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="x"
            type={categorical ? 'category' : 'number'}
            scale={log ? 'log' : 'auto'}
            domain={categorical ? undefined : ['dataMin', 'dataMax']}
            ticks={categorical ? undefined : data.map((d) => d.x as number)}
            interval={categorical ? 'preserveStartEnd' : 0}
            tickFormatter={(x: string | number) =>
              categorical ? String(x) : leverText({ kind: 'number', unit: '' }, x)
            }
            tickLine={false}
            axisLine={{ stroke: 'var(--border-strong)' }}
            tick={{ fill: 'var(--ink-3)' }}
            minTickGap={12}
          />
          <YAxis
            tickFormatter={(cents: number) => formatCentsShort(cents, currency)}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--ink-3)' }}
            width={64}
            domain={['auto', 'auto']}
          />
          <Tooltip
            cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1 }}
            content={({ active, payload }) => {
              const p = active
                ? (payload?.[0]?.payload as (typeof data)[number] | undefined)
                : undefined
              if (!p) return null
              return (
                <TooltipCard
                  title={`${lever?.label ?? curve.lever}: ${leverText(unit, p.value)}${p.current ? ' (current)' : ''}`}
                  rows={[
                    {
                      label: 'Monthly total',
                      value: formatCents(p.total, currency),
                      color: 'var(--chart-1)',
                    },
                    ...(curve.serviceId
                      ? [{ label: 'This service', value: formatCents(p.service, currency) }]
                      : []),
                  ]}
                />
              )
            }}
          />
          {data
            .filter((d) => d.current)
            .map((d) => (
              <ReferenceLine key="current" x={d.x} stroke="var(--border-strong)" />
            ))}
          <Line
            type="monotone"
            dataKey="total"
            stroke="var(--chart-1)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={(props: {
              cx?: number
              cy?: number
              payload?: (typeof data)[number]
              index?: number
            }) => {
              const { cx, cy, payload, index } = props
              if (cx === undefined || cy === undefined) return <g key={index} />
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={payload?.current ? 5 : 3}
                  fill="var(--chart-1)"
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 6, stroke: 'var(--surface)', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// --- tornado: which levers swing the total most ---------------------------------------------------

/**
 * One row per lever: the change in the monthly total when that lever alone moves to a lower
 * setting (series 1) or a higher one (series 2), drawn either side of the scenario's total.
 * Settings and deltas are written on every row, so color is never the only cue.
 */
export function TornadoChart({
  bars,
  names,
  baseCents,
  currency = 'USD',
  onSelect,
}: {
  bars: TornadoOut[]
  names: Record<string, string>
  baseCents: number
  currency?: string
  onSelect?: (bar: TornadoOut) => void
}) {
  if (!bars.length) return <p className="text-ink-3 text-xs">No lever moves the total yet.</p>
  const span = Math.max(
    ...bars.flatMap((b) => [Math.abs(b.lowCents - baseCents), Math.abs(b.highCents - baseCents)]),
    1,
  )
  const pct = (cents: number) => `${(Math.abs(cents - baseCents) / span) * 50}%`
  const signed = (cents: number) => {
    const d = cents - baseCents
    if (d === 0) return '±0'
    return `${d > 0 ? '+' : '−'}${formatCentsShort(Math.abs(d), currency)}`
  }
  return (
    <div className="flex flex-col gap-3">
      <Legend
        items={[
          { label: 'Lower setting', className: 'bg-chart-1' },
          { label: 'Higher setting', className: 'bg-chart-2' },
        ]}
      />
      <ul className="flex flex-col gap-2">
        {bars.map((bar) => {
          const who = bar.serviceId ? (names[bar.serviceId] ?? bar.serviceId) : 'Workload'
          const lever = { kind: typeof bar.lowValue === 'string' ? 'enum' : 'number', unit: '' }
          const Row = onSelect ? 'button' : 'div'
          return (
            <li key={`${bar.serviceId}:${bar.lever}`}>
              <Row
                type={onSelect ? 'button' : undefined}
                onClick={onSelect ? () => onSelect(bar) : undefined}
                className={cn(
                  'flex w-full flex-col gap-1 text-left text-xs',
                  onSelect && 'cursor-pointer',
                )}
              >
                <span className="flex items-baseline gap-2">
                  <span className="text-ink-2 min-w-0 flex-1 truncate">
                    {who} · {bar.label}
                  </span>
                  <span className="tabular text-ink-3">
                    {leverText(lever, bar.lowValue)} {signed(bar.lowCents)} ·{' '}
                    {leverText(lever, bar.highValue)} {signed(bar.highCents)}
                  </span>
                </span>
                <span className="relative block h-2 w-full">
                  <span className="bg-border-strong absolute inset-y-[-2px] left-1/2 w-px" />
                  <Half
                    cents={bar.lowCents}
                    base={baseCents}
                    width={pct(bar.lowCents)}
                    tone="bg-chart-1"
                  />
                  <Half
                    cents={bar.highCents}
                    base={baseCents}
                    width={pct(bar.highCents)}
                    tone="bg-chart-2"
                  />
                </span>
              </Row>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Half({
  cents,
  base,
  width,
  tone,
}: {
  cents: number
  base: number
  width: string
  tone: string
}) {
  if (cents === base) return null
  const right = cents > base
  return (
    <span
      className={cn('absolute inset-y-0 rounded-full', tone)}
      style={right ? { left: 'calc(50% + 1px)', width } : { right: 'calc(50% + 1px)', width }}
    />
  )
}

// --- range: low / expected / high --------------------------------------------------------------------

/**
 * How much the total depends on traffic: every workload volume scaled by the low and high factors.
 * A single track from low to high with the expected value marked, plus the three numbers.
 */
export function CostRangeBand({ range, currency = 'USD' }: { range: RangeOut; currency?: string }) {
  const { lowCents: low, expectedCents: expected, highCents: high } = range
  const span = Math.max(high - low, 1)
  const at = ((expected - low) / span) * 100
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2 text-xs">
        <Figure label={`Low (×${range.lowFactor})`} value={formatCents(low, currency)} />
        <Figure label="Expected" value={formatCents(expected, currency)} strong />
        <Figure
          label={`High (×${range.highFactor})`}
          value={formatCents(high, currency)}
          align="right"
        />
      </div>
      <div className="relative h-3" aria-hidden>
        <span className="bg-sunken absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full" />
        <span className="bg-chart-1/30 absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full" />
        <span
          className="bg-chart-1 border-surface absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          style={{ left: `${Math.min(100, Math.max(0, at))}%` }}
        />
      </div>
      <p className="text-ink-3 text-xs">
        Workload volumes (requests, storage, transfer) scaled ×{range.lowFactor} and ×
        {range.highFactor}; sizes and instance types stay as in the scenario. A wide band means the
        estimate depends on traffic you have not measured yet.
      </p>
    </div>
  )
}

function Figure({
  label,
  value,
  strong,
  align,
}: {
  label: string
  value: string
  strong?: boolean
  align?: 'right'
}) {
  return (
    <div className={cn('flex flex-col', align === 'right' && 'items-end')}>
      <span className="text-ink-3 text-2xs">{label}</span>
      <span className={cn('text-ink', strong ? 'text-base font-medium' : 'text-sm')}>{value}</span>
    </div>
  )
}

function Legend({ items }: { items: { label: string; className: string }[] }) {
  return (
    <ul className="text-ink-2 flex flex-wrap gap-3 text-xs" aria-label="Legend">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span className={cn('size-2 rounded-[2px]', item.className)} />
          {item.label}
        </li>
      ))}
    </ul>
  )
}

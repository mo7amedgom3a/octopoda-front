import { useQuery } from '@tanstack/react-query'
import { Radio } from 'lucide-react'
import { useMemo } from 'react'

import { CostValue, formatCents, RelativeTime } from '@/components/data'
import { useLiveChanges } from '@/services/realtime.service'

import { liveCostQuery } from '../api/queries'

/**
 * The live graph priced now. Every change (canvas, `.octo`, an accepted proposal) re-prices it,
 * while the saved estimate below only moves when a scan finishes. The delta is against that saved
 * estimate, so the person sees what their unsaved-to-a-scan changes cost.
 */
export function LiveCostCard({
  architectureId,
  savedCents,
  savedLabel,
  compact = false,
}: {
  architectureId: string
  /** The latest saved (scanned) estimate, to compare with. */
  savedCents?: number | null
  savedLabel?: string
  compact?: boolean
}) {
  const live = useQuery(liveCostQuery(architectureId))
  const lastPatch = useLiveChanges((state) => state.lastPatch[architectureId])
  const data = live.data
  const currency = data?.currency ?? 'USD'

  const top = useMemo(() => {
    if (!data) return []
    const labels = new Map<string, string>()
    for (const line of data.lines) if (!labels.has(line.serviceId)) labels.set(line.serviceId, line.label)
    return Object.entries(data.totalsByService)
      .filter(([, cents]) => cents > 0)
      .sort(([, left], [, right]) => right - left)
      .slice(0, 4)
      .map(([id, cents]) => ({ id, label: labels.get(id) ?? id, cents }))
  }, [data])

  if (live.isPending) {
    return (
      <div className="bg-surface text-ink-3 rounded-lg border p-4 text-xs" data-testid="live-cost">
        Pricing the live architecture…
      </div>
    )
  }
  if (live.isError) return null
  if (data === null || data === undefined) {
    return (
      <div className="bg-surface text-ink-3 rounded-lg border p-4 text-xs" data-testid="live-cost">
        <span className="text-ink-2 font-medium">Live estimate unavailable.</span> There are no
        prices for this architecture&apos;s region yet.
      </div>
    )
  }

  const delta = savedCents != null ? data.totalMonthlyCents - savedCents : null
  return (
    <div
      className="bg-surface flex flex-col gap-3 rounded-lg border p-4"
      data-testid="live-cost"
      data-total-cents={data.totalMonthlyCents}
    >
      <div className="text-ink-3 flex flex-wrap items-center gap-1.5 text-xs font-medium">
        <Radio className="text-diff-added size-3.5" aria-hidden />
        Live estimate
        <span className="text-ink-4 font-normal">
          · {data.region} · {data.profile}
          {lastPatch ? (
            <>
              {' '}
              · updated <RelativeTime value={new Date(lastPatch.at).toISOString()} />
            </>
          ) : (
            ' · follows every change'
          )}
        </span>
        {live.isFetching && <span className="text-ink-4 font-normal">· re-pricing…</span>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-semibold tabular-nums" data-testid="live-cost-total">
          <CostValue cents={data.totalMonthlyCents} currency={currency} short />
        </span>
        <span className="text-ink-3 text-xs">/ month</span>
        {delta !== null && (
          <span
            data-testid="live-cost-delta"
            className={
              delta > 0
                ? 'text-diff-removed-fg text-xs font-medium tabular-nums'
                : delta < 0
                  ? 'text-diff-added-fg text-xs font-medium tabular-nums'
                  : 'text-ink-3 text-xs tabular-nums'
            }
          >
            {delta === 0
              ? `same as ${savedLabel ?? 'the last scan'}`
              : `${delta > 0 ? '+' : '−'}${formatCents(Math.abs(delta), currency)} vs ${savedLabel ?? 'the last scan'}`}
          </span>
        )}
      </div>
      {!compact && top.length > 0 && (
        <ul className="text-ink-3 grid gap-1 text-xs sm:grid-cols-2">
          {top.map((item) => (
            <li key={item.id} className="flex min-w-0 items-center justify-between gap-2">
              <span className="truncate">{item.label}</span>
              <span className="text-ink-2 tabular-nums">{formatCents(item.cents, currency)}</span>
            </li>
          ))}
        </ul>
      )}
      {!compact && data.unpriced.length > 0 && (
        <p className="text-2xs text-ink-4">
          {data.unpriced.length} component{data.unpriced.length === 1 ? '' : 's'} not priced yet.
        </p>
      )}
    </div>
  )
}

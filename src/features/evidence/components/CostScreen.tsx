import { Link } from '@tanstack/react-router'
import { Coins } from 'lucide-react'
import type { ReactNode } from 'react'

import { BreakdownBar, ChartFrame, DonutChart, StatRow, StatTile } from '@/components/charts'
import { CostValue, formatCents, formatCentsShort, RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import { useEstimate, useVersions } from '../api/hooks'
import { byCategory, byComponent } from '../lib/cost-breakdown'
import { CostPanel } from './CostPanel'
import { LiveCostCard } from './LiveCostCard'

export interface CostSearch {
  version?: string
}

/**
 * The architecture's cost page: headline tiles, where the money goes (category and component
 * charts), an optional trend slot, then the full line-item panel with the what-if profiles.
 */
export function CostScreen({
  architectureId,
  search,
  onSearch,
  trend,
  explore,
  defaultVersionId,
}: {
  architectureId: string
  search: CostSearch
  onSearch: (next: Partial<CostSearch>) => void
  /** Cost across versions; the route passes it in (it needs the insights feature). */
  trend?: ReactNode
  /** What-if levers and charts on the live graph; the route passes it in (cost-explorer feature). */
  explore?: ReactNode
  /** The version to show when the URL names none: the latest one with a saved estimate. */
  defaultVersionId?: string
}) {
  const versions = useVersions(architectureId)
  const selected =
    versions.data?.find((version) => version.id === (search.version ?? defaultVersionId)) ??
    versions.data?.[0]
  const estimate = useEstimate(architectureId, selected?.id)
  const data = estimate.data
  const currency = data?.currency ?? 'USD'
  const fmt = (cents: number) => formatCents(cents, currency)
  const categories = data ? byCategory(data.lines) : []
  const components = data ? byComponent(data.lines) : []
  const top = components[0]

  return (
    <Page
      title="Cost"
      description="The live estimate follows every change; the saved estimate comes with each version's scan."
      toolbar={
        versions.data && versions.data.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selected?.id} onValueChange={(id) => onSearch({ version: id })}>
              <SelectTrigger size="sm" aria-label="Version" className="max-w-[280px]">
                <SelectValue placeholder="Version" />
              </SelectTrigger>
              <SelectContent>
                {versions.data.map((version) => (
                  <SelectItem key={version.id} value={version.id}>
                    v{version.seq}
                    {version.message ? ` · ${version.message.slice(0, 60)}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected && (
              <span className="text-2xs text-ink-3">
                created <RelativeTime value={selected.createdAt} />
              </span>
            )}
          </div>
        ) : undefined
      }
    >
      <LiveCostCard
        architectureId={architectureId}
        savedCents={data?.totalCents}
        savedLabel={selected ? `v${selected.seq}` : undefined}
      />
      {explore && (
        <PageSection
          title="Explore"
          className="mt-6"
          actions={<span className="text-ink-3 text-xs">Nothing changes until you apply</span>}
        >
          {explore}
        </PageSection>
      )}
      <div className="h-6" aria-hidden />
      {versions.isError ? (
        <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
      ) : versions.isPending ? (
        <ListSkeleton rows={6} />
      ) : versions.data.length === 0 ? (
        <EmptyState
          icon={Coins}
          title="No versions yet"
          description="Cost is estimated per version. Accept a change or import a plan first."
          className="rounded-lg border border-dashed py-16"
        />
      ) : (
        <div className="space-y-6">
          {data && (
            <>
              <StatRow>
                <StatTile
                  label="Monthly estimate"
                  value={<CostValue cents={data.totalCents} currency={currency} short />}
                  hint={`${data.assumptions.region} · ${data.assumptions.profile}`}
                />
                <StatTile
                  label="Largest category"
                  value={categories[0]?.label ?? '—'}
                  hint={categories[0] ? fmt(categories[0].value) : undefined}
                />
                <StatTile
                  label="Costliest component"
                  value={<span className="text-base">{top?.label ?? '—'}</span>}
                  hint={top ? fmt(top.value) : undefined}
                />
                <StatTile
                  label="Hidden + unallocated"
                  value={formatCentsShort(data.hiddenCents + data.unallocatedCents, currency)}
                  hint="Transfer, requests and shared costs"
                />
              </StatRow>
              <div className="grid gap-3 lg:grid-cols-2">
                <ChartFrame title="By category">
                  <DonutChart
                    items={categories}
                    format={fmt}
                    centerLabel={formatCentsShort(data.totalCents, currency)}
                  />
                </ChartFrame>
                <ChartFrame title="By component" caption="Top components by monthly cost">
                  <BreakdownBar items={components} format={fmt} limit={6} />
                </ChartFrame>
              </div>
            </>
          )}
          {trend}
          <PageSection
            title="Line items"
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/architectures/$architectureId/evidence" params={{ architectureId }}>
                  Security
                </Link>
              </Button>
            }
          >
            <CostPanel
              arcId={architectureId}
              estimate={estimate.data}
              isPending={estimate.isPending}
              error={estimate.error}
              onRetry={() => void estimate.refetch()}
            />
          </PageSection>
        </div>
      )}
    </Page>
  )
}

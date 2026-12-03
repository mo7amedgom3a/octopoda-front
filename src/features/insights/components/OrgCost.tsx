import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Coins } from 'lucide-react'

import { BreakdownBar, ChartFrame, DonutChart, StatRow, StatTile } from '@/components/charts'
import { CostValue, formatCents, formatCentsShort } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { categoryLabel } from '@/features/evidence'
import type { BreakdownOut } from '@/shared/api/sdk'
import { Badge } from '@/shared/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { useSession } from '@/stores/session.store'

import { orgCostQuery } from '../api/queries'
import { COST_STATUS_LABEL } from '../lib/present'
import { ArchName } from './bits'

const toItems = (rows: BreakdownOut[]) =>
  rows.map((r) => ({ key: r.key, label: r.label, value: r.monthlyCents }))

/** Where the org's monthly estimate goes: by environment, project, category and architecture. */
export function OrgCost() {
  const org = useSession((s) => s.org)
  const navigate = useNavigate()
  const cost = useQuery({ ...orgCostQuery(org?.slug ?? ''), enabled: Boolean(org) })

  if (cost.isError) {
    return (
      <Page title="Cost">
        <ErrorState error={cost.error} onRetry={() => void cost.refetch()} />
      </Page>
    )
  }
  if (cost.isPending) {
    return (
      <Page title="Cost">
        <ListSkeleton rows={8} />
      </Page>
    )
  }
  const c = cost.data
  const fmt = (cents: number) => formatCents(cents, c.currency)
  const priced = c.byArchitecture.length
  const largestEnv = c.byEnvironment[0]

  return (
    <Page
      title="Cost"
      description="Monthly estimates saved with each architecture's latest scan. Prices are list prices."
    >
      <div className="space-y-6">
        <StatRow>
          <StatTile
            label="Monthly estimate"
            value={<CostValue cents={c.totalMonthlyCents} currency={c.currency} short />}
            hint={`${priced} priced architectures`}
          />
          <StatTile
            label="Largest environment"
            value={largestEnv?.label ?? '—'}
            hint={largestEnv ? fmt(largestEnv.monthlyCents) : undefined}
          />
          <StatTile
            label="Largest category"
            value={c.byCategory[0] ? categoryLabel(c.byCategory[0].key) : '—'}
            hint={c.byCategory[0] ? fmt(c.byCategory[0].monthlyCents) : undefined}
          />
          <StatTile
            label="Not priced"
            value={c.unpricedArchitectures.length}
            hint={
              c.unpricedArchitectures.length
                ? 'Listed below with the reason'
                : 'Every architecture is priced'
            }
          />
        </StatRow>

        {priced === 0 ? (
          <EmptyState
            icon={Coins}
            title="No estimates yet"
            description="A scan prices an architecture's version. Run one from an architecture's Security page."
            className="rounded-lg border border-dashed py-16"
          />
        ) : (
          <>
            <div className="grid gap-3 lg:grid-cols-2">
              <ChartFrame title="By category">
                <DonutChart
                  items={c.byCategory.map((r) => ({
                    key: r.key,
                    label: categoryLabel(r.key),
                    value: r.monthlyCents,
                  }))}
                  format={fmt}
                  centerLabel={formatCentsShort(c.totalMonthlyCents, c.currency)}
                />
              </ChartFrame>
              <ChartFrame title="By environment">
                <BreakdownBar items={toItems(c.byEnvironment)} format={fmt} />
              </ChartFrame>
              <ChartFrame title="By project">
                <BreakdownBar
                  items={c.byProject.map((r) => ({
                    key: r.key,
                    label: r.label,
                    value: r.monthlyCents,
                    onSelect: () =>
                      void navigate({ to: '/projects/$projectId', params: { projectId: r.key } }),
                  }))}
                  format={fmt}
                />
              </ChartFrame>
              <ChartFrame title="By region">
                <BreakdownBar items={toItems(c.byRegion)} format={fmt} />
              </ChartFrame>
            </div>

            <PageSection title="By architecture">
              <div className="bg-surface overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Architecture</TableHead>
                      <TableHead>Where</TableHead>
                      <TableHead>Top category</TableHead>
                      <TableHead className="text-right">Monthly</TableHead>
                      <TableHead className="text-right">Share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.byArchitecture.map((r) => {
                      const top = Object.entries(r.byCategory).sort((a, b) => b[1] - a[1])[0]
                      return (
                        <TableRow key={r.architecture.id}>
                          <TableCell className="max-w-56">
                            <ArchName
                              id={r.architecture.id}
                              name={r.architecture.name}
                              projectName={r.architecture.projectName}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Badge variant="outline" className="font-mono">
                                {r.architecture.region}
                              </Badge>
                              <Badge variant="outline">{r.architecture.environment}</Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-ink-2 text-xs">
                            {top ? `${categoryLabel(top[0])} · ${fmt(top[1])}` : '—'}
                          </TableCell>
                          <TableCell className="text-right">
                            <CostValue cents={r.monthlyCents} currency={c.currency} />
                          </TableCell>
                          <TableCell className="tabular text-ink-3 text-right text-xs">
                            {c.totalMonthlyCents
                              ? Math.round((r.monthlyCents / c.totalMonthlyCents) * 100)
                              : 0}
                            %
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </PageSection>
          </>
        )}

        {c.unpricedArchitectures.length > 0 && (
          <PageSection title="Not priced">
            <ul className="bg-surface divide-y rounded-lg border" data-testid="unpriced">
              {c.unpricedArchitectures.map((u) => (
                <li key={u.architecture.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <ArchName
                    id={u.architecture.id}
                    name={u.architecture.name}
                    projectName={u.architecture.projectName}
                    className="flex-1"
                  />
                  <Badge variant="outline" className="font-mono">
                    {u.architecture.region}
                  </Badge>
                  <span className="text-ink-3 w-40 text-right text-xs">
                    {COST_STATUS_LABEL[u.costStatus]}
                  </span>
                </li>
              ))}
            </ul>
          </PageSection>
        )}
      </div>
    </Page>
  )
}

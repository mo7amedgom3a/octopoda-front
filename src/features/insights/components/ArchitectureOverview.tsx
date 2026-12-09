import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, GitPullRequestArrow, History } from 'lucide-react'

import {
  ChartFrame,
  DonutChart,
  SeverityBar,
  StatRow,
  StatTile,
  type SeverityCounts,
} from '@/components/charts'
import {
  CostDelta,
  CostValue,
  formatCents,
  formatCentsShort,
  IdChip,
  RelativeTime,
} from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { StatusBadge } from '@/components/status'
import { architectureQuery } from '@/features/architecture-canvas'
import {
  byCategory,
  LiveCostCard,
  QuickChecks,
  useEstimate,
  useVersions,
} from '@/features/evidence'
import { proposalsQuery } from '@/features/proposals'
import { syncHealthQuery } from '@/features/workspace'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { useSession } from '@/stores/session.store'

import { costHistoryQuery, orgArchitecturesQuery } from '../api/queries'
import { COST_STATUS_LABEL, urgentCount } from '../lib/present'
import { CostTrend } from './CostTrend'

/**
 * One architecture at a glance: what it is, what it costs (and how that moved), what the scanners
 * found, what is waiting for review, and the latest versions. Every block links to its full page.
 */
export function ArchitectureOverview({ architectureId }: { architectureId: string }) {
  const navigate = useNavigate()
  const arc = useQuery(architectureQuery(architectureId))
  const org = useSession((st) => st.org?.slug ?? '')
  const versions = useVersions(architectureId)
  const latest = versions.data?.[0]
  // The same numbers as the org dashboards: latest *saved* estimate and latest *scanned* version.
  const summaries = useQuery({
    ...orgArchitecturesQuery(org, { projectId: arc.data?.projectId }),
    enabled: Boolean(org && arc.data),
  })
  const summary = summaries.data?.find((x) => x.id === architectureId)
  const history = useQuery(costHistoryQuery(architectureId))
  const priced = (history.data?.data ?? []).filter((p) => p.totalCents != null)
  const lastPriced = priced.at(-1)
  const prevPriced = priced.at(-2)
  const estimate = useEstimate(architectureId, lastPriced?.versionId)
  const proposals = useQuery(proposalsQuery(architectureId))
  const open = proposals.data?.filter((p) => p.status === 'open') ?? []
  const health = useQuery({
    ...syncHealthQuery(arc.data?.projectId ?? ''),
    enabled: Boolean(arc.data),
    retry: false,
  })

  if (arc.isError) return <ErrorState error={arc.error} onRetry={() => void arc.refetch()} />
  if (arc.isPending) {
    return (
      <Page title="Overview">
        <ListSkeleton rows={6} />
      </Page>
    )
  }

  const a = arc.data
  const currency = summary?.currency ?? history.data?.currency ?? 'USD'
  const delta =
    lastPriced?.totalCents != null && prevPriced?.totalCents != null
      ? lastPriced.totalCents - prevPriced.totalCents
      : undefined
  const scanned = Boolean(summary?.lastScanAt)
  const counts: SeverityCounts = summary?.findings ?? {}
  const urgent = summary ? urgentCount(summary.findings) : 0
  const goSecurity = (severity?: string) =>
    void navigate({
      to: '/architectures/$architectureId/evidence',
      params: { architectureId },
      search: severity ? { severity: severity as never } : {},
    })

  return (
    <Page
      title={a.name}
      description={a.description || undefined}
      actions={
        <Button asChild>
          <Link to="/architectures/$architectureId" params={{ architectureId }}>
            Open canvas
          </Link>
        </Button>
      }
      toolbar={
        <div className="text-ink-3 flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className="font-mono">
            {a.provider} · {a.region}
          </Badge>
          <Badge variant="outline">{a.environment}</Badge>
          {a.archivedAt && <Badge variant="secondary">Archived</Badge>}
          <span>
            created <RelativeTime value={a.createdAt} />
          </span>
          <span className="flex items-center gap-1">
            · agent id <IdChip value={a.id} />
          </span>
          {latest && (
            <span>
              · v{latest.seq} by {latest.createdBy.name ?? latest.createdBy.type}{' '}
              <RelativeTime value={latest.createdAt} />
            </span>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        <StatRow>
          <StatTile
            label="Monthly estimate"
            value={
              summary?.monthlyCents != null ? (
                <CostValue cents={summary.monthlyCents} currency={currency} short />
              ) : (
                '—'
              )
            }
            delta={delta ? <CostDelta cents={delta} currency={currency} /> : undefined}
            hint={
              summary && summary.monthlyCents == null
                ? COST_STATUS_LABEL[summary.costStatus]
                : lastPriced
                  ? `Saved with v${lastPriced.seq}${prevPriced ? ` · vs v${prevPriced.seq}` : ''}`
                  : 'Run a scan to save an estimate'
            }
          />
          <StatTile
            label="Critical + high"
            value={scanned ? urgent : '—'}
            hint={
              scanned && summary?.lastScanAt ? (
                <>
                  {summary.findings.total ?? 0} open · scanned{' '}
                  <RelativeTime value={summary.lastScanAt} />
                </>
              ) : (
                'Not scanned'
              )
            }
          />
          <StatTile
            label="Open proposals"
            value={open.length}
            hint={open[0] ? open[0].title : 'Nothing waiting'}
          />
          <StatTile
            label="Sync"
            value={
              health.data ? (
                <StatusBadge kind="sync" value={health.data.status} className="text-xs" />
              ) : (
                '—'
              )
            }
            hint={`${versions.data?.length ?? 0} versions`}
          />
        </StatRow>

        {/* What the live graph costs and trips right now; the tiles above are the saved scan. */}
        <div className="grid gap-3 lg:grid-cols-2">
          <LiveCostCard
            architectureId={architectureId}
            savedCents={summary?.monthlyCents ?? lastPriced?.totalCents}
            savedLabel={lastPriced ? `v${lastPriced.seq}` : undefined}
          />
          <QuickChecks architectureId={architectureId} projectId={a.projectId} limit={4} />
        </div>

        <CostTrend architectureId={architectureId} />

        <div className="grid gap-3 lg:grid-cols-2">
          <ChartFrame
            title="Cost by category"
            caption={lastPriced ? `Saved estimate of v${lastPriced.seq}` : undefined}
            actions={<MoreLink to="/architectures/$architectureId/cost" id={architectureId} />}
          >
            {estimate.data ? (
              <DonutChart
                items={byCategory(estimate.data.lines)}
                format={(v) => formatCents(v, currency)}
                centerLabel={formatCentsShort(estimate.data.totalCents, currency)}
              />
            ) : (
              <p className="text-ink-3 text-xs">No saved estimate yet. A scan saves one.</p>
            )}
          </ChartFrame>
          <ChartFrame
            title="Findings"
            caption="Latest scan"
            actions={<MoreLink to="/architectures/$architectureId/evidence" id={architectureId} />}
          >
            {scanned ? (
              <SeverityBar counts={counts} onSelect={(sev) => goSecurity(sev)} />
            ) : (
              <p className="text-ink-3 text-xs">Not scanned yet.</p>
            )}
          </ChartFrame>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <PageSection
            className="mt-0"
            title="Recent versions"
            actions={<MoreLink to="/architectures/$architectureId/versions" id={architectureId} />}
          >
            {versions.data && versions.data.length > 0 ? (
              <ul className="bg-surface divide-y rounded-lg border">
                {versions.data.slice(0, 5).map((v) => (
                  <li key={v.id}>
                    <Link
                      to="/architectures/$architectureId/versions"
                      params={{ architectureId }}
                      search={{ to: v.id }}
                      className="hover:bg-sunken flex items-center gap-3 px-3 py-2 text-sm"
                    >
                      <History className="text-ink-3 size-3.5 shrink-0" />
                      <span className="tabular w-8 font-medium">v{v.seq}</span>
                      <span className="text-ink-2 min-w-0 flex-1 truncate">
                        {v.message || v.label}
                      </span>
                      <span className="text-2xs text-ink-3 shrink-0">
                        {v.createdBy.name ?? v.createdBy.type} ·{' '}
                        <RelativeTime value={v.createdAt} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={History}
                title="No versions yet"
                description="Accepting a change creates the first version."
                className="rounded-lg border border-dashed py-8"
              />
            )}
          </PageSection>
          <PageSection
            className="mt-0"
            title="Waiting for review"
            actions={<MoreLink to="/architectures/$architectureId/proposals" id={architectureId} />}
          >
            {open.length > 0 ? (
              <ul className="bg-surface divide-y rounded-lg border">
                {open.slice(0, 5).map((p) => (
                  <li key={p.id}>
                    <Link
                      to="/architectures/$architectureId"
                      params={{ architectureId }}
                      search={{ proposal: p.id }}
                      className="hover:bg-sunken flex items-center gap-3 px-3 py-2 text-sm"
                    >
                      <GitPullRequestArrow className="text-ink-3 size-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{p.title}</span>
                      {p.impact.costDeltaCents != null && p.impact.costDeltaCents !== 0 && (
                        <CostDelta cents={p.impact.costDeltaCents} />
                      )}
                      <span className="text-2xs text-ink-3 shrink-0">
                        <RelativeTime value={p.createdAt} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={GitPullRequestArrow}
                title="Nothing waiting"
                description="Proposals from the agent, imports and teammates show up here."
                className="rounded-lg border border-dashed py-8"
              />
            )}
          </PageSection>
        </div>
      </div>
    </Page>
  )
}

function MoreLink({ to, id }: { to: string; id: string }) {
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link to={to as never} params={{ architectureId: id } as never}>
        View all <ArrowRight className="size-3.5" />
      </Link>
    </Button>
  )
}

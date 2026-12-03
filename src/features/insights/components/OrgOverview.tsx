import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, FolderPlus } from 'lucide-react'

import { BreakdownBar, ChartFrame, SeverityBar, StatRow, StatTile } from '@/components/charts'
import { CostValue, formatCents, RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { StatusBadge } from '@/components/status'
import { Button } from '@/shared/ui/button'
import { useSession } from '@/stores/session.store'

import { orgOverviewQuery } from '../api/queries'
import { actionLabel, urgentCount } from '../lib/present'

const SYNC_ORDER = ['healthy', 'degraded', 'stale', 'error', 'idle']

/** The org home: cost, findings, review queue and health across every architecture. */
export function OrgOverview() {
  const org = useSession((s) => s.org)
  const navigate = useNavigate()
  const overview = useQuery({ ...orgOverviewQuery(org?.slug ?? ''), enabled: Boolean(org) })

  if (overview.isError) {
    return (
      <Page title="Overview">
        <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
      </Page>
    )
  }
  if (overview.isPending) {
    return (
      <Page title="Overview">
        <ListSkeleton rows={8} />
      </Page>
    )
  }
  const o = overview.data
  const fmt = (cents: number) => formatCents(cents, o.currency)

  if (o.counts.architectures === 0) {
    return (
      <Page title="Overview" description={org?.name}>
        <EmptyState
          icon={FolderPlus}
          title={o.counts.projects ? 'No architectures yet' : 'Create your first project'}
          description="A project groups the architectures of one system. Cost, findings and reviews appear here once you have one."
          action={
            <Button asChild>
              <Link to="/projects">Go to projects</Link>
            </Button>
          }
          className="rounded-lg border border-dashed py-20"
        />
      </Page>
    )
  }

  const unpriced = o.counts.architectures - o.counts.pricedArchitectures
  return (
    <Page title="Overview" description={`Everything in ${org?.name ?? 'this organization'}`}>
      <div className="space-y-6">
        <StatRow>
          <StatTile
            label="Monthly estimate"
            value={<CostValue cents={o.totalMonthlyCents} currency={o.currency} short />}
            hint={
              unpriced > 0
                ? `${o.counts.pricedArchitectures} of ${o.counts.architectures} architectures priced`
                : `${o.counts.architectures} architectures`
            }
          />
          <StatTile
            label="Architectures"
            value={o.counts.architectures}
            hint={`${o.counts.projects} projects · ${o.counts.versionsLast7Days} versions this week`}
          />
          <StatTile
            label="Open proposals"
            value={o.counts.openProposals}
            hint={o.counts.openProposals ? 'Waiting for review' : 'Nothing waiting'}
          />
          <StatTile
            label="Critical + high"
            value={urgentCount(o.findings)}
            hint={`${o.findings.total ?? 0} open findings`}
          />
        </StatRow>

        <div className="grid gap-3 lg:grid-cols-2">
          <ChartFrame
            title="Costliest architectures"
            caption="Latest saved estimate"
            actions={<More to="/cost" />}
          >
            <BreakdownBar
              limit={5}
              format={fmt}
              empty="No architecture has a saved estimate yet. A scan saves one."
              items={o.topCost.map((r) => ({
                key: r.architecture.id,
                label: r.architecture.name,
                value: r.monthlyCents,
                onSelect: () =>
                  void navigate({
                    to: '/architectures/$architectureId/cost',
                    params: { architectureId: r.architecture.id },
                  }),
              }))}
            />
          </ChartFrame>
          <ChartFrame
            title="Open findings"
            caption="Latest scan of each architecture"
            actions={<More to="/security" />}
          >
            <SeverityBar counts={o.findings} />
            <div className="text-ink-3 mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span className="text-ink-2 font-medium">Sync, by project</span>
              {SYNC_ORDER.filter((s) => o.syncByStatus[s]).map((s) => (
                <span key={s} className="inline-flex items-center gap-1">
                  <StatusBadge kind="sync" value={s} count={o.syncByStatus[s]} />
                </span>
              ))}
            </div>
          </ChartFrame>
        </div>

        {o.activityVisible && (
          <PageSection title="Recent activity" actions={<More to="/activity" />}>
            {o.recentActivity.length ? (
              <ul className="bg-surface divide-y rounded-lg border">
                {o.recentActivity.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{e.actor.name ?? e.actor.type}</span>{' '}
                      <span className="text-ink-2">{actionLabel(e.action).toLowerCase()}</span>{' '}
                      <span className="text-ink-3 font-mono text-xs">{e.subjectId}</span>
                    </span>
                    {e.outcome && e.outcome !== 'success' && (
                      <span className="text-2xs text-ink-3">{e.outcome}</span>
                    )}
                    <span className="text-2xs text-ink-3 shrink-0">
                      <RelativeTime value={e.occurredAt} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-3 text-sm">No activity yet.</p>
            )}
          </PageSection>
        )}
      </div>
    </Page>
  )
}

function More({ to }: { to: '/cost' | '/security' | '/activity' }) {
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link to={to}>
        View all <ArrowRight className="size-3.5" />
      </Link>
    </Button>
  )
}

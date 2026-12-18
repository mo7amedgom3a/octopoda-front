import { useQuery } from '@tanstack/react-query'
import { GitBranch } from 'lucide-react'

import { RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { StatusBadge } from '@/components/status'
import { architectureQuery } from '@/features/architecture-canvas'
import { autoApplyView, shortSha, SyncStateView, syncStateQuery, syncsQuery } from '@/features/git'
import { syncHealthQuery } from '@/features/workspace'
import type { AdapterHealthOut, SyncOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'

import { AdapterRegistry } from './AdapterRegistry'
import { AttemptHistory } from './AttemptHistory'

/** Adapter health for the project, then the architecture's git sync: state, conflicts, timeline. */
export function SyncHealthScreen({ architectureId }: { architectureId: string }) {
  const arc = useQuery(architectureQuery(architectureId))
  const health = useQuery({
    ...syncHealthQuery(arc.data?.projectId ?? ''),
    enabled: Boolean(arc.data?.projectId),
  })
  const gitState = useQuery(syncStateQuery(architectureId))
  const syncs = useQuery({ ...syncsQuery(architectureId), enabled: Boolean(gitState.data) })

  return (
    <Page
      title="Sync health"
      description="Whether every source of truth feeding this architecture is healthy, and where the repository and the platform stand."
    >
      <PageSection title="Adapters">
        {health.isLoading || arc.isLoading ? (
          <ListSkeleton rows={3} />
        ) : health.error ? (
          <ErrorState error={health.error} />
        ) : (
          <div className="space-y-4">
            {health.data?.adapters.length ? (
              <Adapters adapters={health.data.adapters} />
            ) : (
              <p className="text-ink-3 text-sm">No adapters report for this project yet.</p>
            )}
            {arc.data && (
              <AttemptHistory
                projectId={arc.data.projectId}
                adapters={health.data?.adapters ?? []}
              />
            )}
          </div>
        )}
      </PageSection>

      <PageSection title="Git">
        {gitState.isLoading ? (
          <ListSkeleton rows={2} />
        ) : gitState.data ? (
          <div className="space-y-4">
            <SyncStateView architectureId={architectureId} state={gitState.data} />
            <SyncTimeline syncs={syncs.data ?? []} loading={syncs.isLoading} />
          </div>
        ) : (
          <EmptyState
            icon={GitBranch}
            title="No repository is bound"
            description="Bind one on the Git page to keep it and this architecture in sync both ways."
          />
        )}
      </PageSection>

      <PageSection title="Adapter registry">
        <AdapterRegistry />
      </PageSection>
    </Page>
  )
}

function Adapters({ adapters }: { adapters: AdapterHealthOut[] }) {
  return (
    <ul className="bg-surface divide-y rounded-lg border" data-testid="sync-adapters">
      {adapters.map((adapter) => (
        <li key={adapter.component} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
          <StatusBadge kind="sync" value={adapter.status} />
          <span className="font-medium">{adapter.displayName}</span>
          <span className="text-ink-3 text-xs">{adapter.direction}</span>
          {adapter.reasons.length > 0 && (
            <span className="text-ink-3 text-xs">{adapter.reasons.join(' · ')}</span>
          )}
          <span className="text-ink-3 ml-auto text-xs">
            {adapter.lastSuccessAt ? (
              <>
                last success <RelativeTime value={adapter.lastSuccessAt} />
              </>
            ) : (
              'never succeeded'
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Each sync with what came of it: applied, held for review, conflict, or failed. */
function SyncTimeline({ syncs, loading }: { syncs: SyncOut[]; loading: boolean }) {
  if (loading) return <ListSkeleton rows={3} />
  if (!syncs.length) return <p className="text-ink-3 text-sm">No sync yet.</p>
  const conflicts = syncs.filter((sync) => outcomeOf(sync)?.status === 'conflict').length
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">
        Timeline
        {conflicts > 0 && (
          <span className="text-diff-removed-fg bg-diff-removed-bg text-2xs ml-2 rounded-full px-2 py-0.5">
            {conflicts} {conflicts === 1 ? 'conflict' : 'conflicts'}
          </span>
        )}
      </h3>
      <ol className="bg-surface divide-y rounded-lg border" data-testid="git-sync-timeline">
        {syncs.map((sync) => {
          const outcome = outcomeOf(sync)
          return (
            <li key={sync.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <span
                className={cn(
                  'text-2xs rounded-full px-1.5 py-0.5 font-medium',
                  sync.status === 'failed'
                    ? 'bg-diff-removed-bg text-diff-removed-fg'
                    : sync.status === 'succeeded'
                      ? 'bg-diff-added-bg text-diff-added-fg'
                      : 'bg-sunken text-ink-2',
                )}
              >
                {sync.status}
              </span>
              <span className="font-mono text-xs">{shortSha(sync.commitSha)}</span>
              <span className="text-ink-3 text-xs">{sync.branch ?? '—'}</span>
              {outcome && (
                <span
                  className={cn(
                    'text-xs',
                    outcome.status === 'conflict' && 'text-diff-removed-fg',
                    outcome.status === 'applied' && 'text-diff-added-fg',
                  )}
                >
                  {OUTCOME_LABEL[outcome.status]}
                </span>
              )}
              <span className="text-ink-3 ml-auto text-xs">
                <RelativeTime value={sync.createdAt} />
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const OUTCOME_LABEL = {
  applied: 'applied',
  held: 'held for review',
  conflict: 'conflict',
  off: 'proposal (auto-apply off)',
  resolved: 'reviewed',
} as const

function outcomeOf(sync: SyncOut) {
  const raw = sync.report.autoApply
  return autoApplyView(raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null)
}

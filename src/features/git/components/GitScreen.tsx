import { useQuery } from '@tanstack/react-query'
import { GitBranch, Loader2, RefreshCw, Unplug } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { isApiError } from '@/shared/api/errors'
import type { PullRequestOut, RepositoryOut, SyncOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { Button } from '@/shared/ui/button'
import { Badge } from '@/shared/ui/badge'
import { cn } from '@/shared/lib/utils'
import { useSession } from '@/stores/session.store'
import { Page } from '@/components/layout/Page'
import { MarkdownText } from '@/shared/ui/markdown'

import {
  bindingQuery,
  commentQuery,
  pullRequestsQuery,
  syncQuery,
  syncsQuery,
} from '../api/queries'
import { useDisconnectRepository, useStartSync } from '../api/mutations'
import { ConnectPanel } from './ConnectPanel'
import { OnboardingPanel } from './OnboardingPanel'
import { SyncStateCard } from './SyncStateCard'

/** One line per sync: status, commit, verdict. Selection drives the report on the right. */
function SyncHistory({
  architectureId,
  selected,
  onSelect,
}: {
  architectureId: string
  selected: string | null
  onSelect: (id: string) => void
}) {
  const { data, isLoading, error } = useQuery(syncsQuery(architectureId))
  if (isLoading) {
    return <p className="text-ink-3">Loading syncs…</p>
  }
  if (error) {
    return <p className="text-danger">Could not read the sync history.</p>
  }
  if (!data?.length) {
    return (
      <p className="text-ink-3">
        No sync yet. Push to a watched branch, or use <span className="font-medium">Pull now</span>.
      </p>
    )
  }
  return (
    <ul className="divide-border-subtle divide-y" data-testid="git-sync-list">
      {data.map((sync) => (
        <li key={sync.id}>
          <button
            type="button"
            onClick={() => onSelect(sync.id)}
            className={cn(
              'hover:bg-surface-2 flex w-full items-center justify-between gap-3 px-3 py-2 text-left',
              selected === sync.id && 'bg-surface-2',
            )}
          >
            <span className="min-w-0">
              <span className="text-2xs text-ink-3 flex items-center gap-2">
                <SyncBadge status={sync.status} />
                <span className="font-mono">{sync.commitSha?.slice(0, 10) || '—'}</span>
                {sync.branch && <span>{sync.branch}</span>}
                {sync.pullRequest && <span>PR #{sync.pullRequest}</span>}
              </span>
              <span className="block truncate text-sm">{summarize(sync)}</span>
            </span>
            <VerdictBadge verdict={sync.verdict} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function SyncBadge({ status }: { status: string }) {
  const tone =
    status === 'succeeded'
      ? 'bg-success/10 text-success'
      : status === 'failed'
        ? 'bg-danger/10 text-danger'
        : 'bg-surface-3 text-ink-2'
  return <span className={cn('rounded-full px-1.5 py-0.5 font-medium', tone)}>{status}</span>
}

function VerdictBadge({ verdict }: { verdict: string | null }) {
  if (!verdict) return null
  const label = verdict === 'pass' ? '✅ pass' : verdict === 'warn' ? '⚠️ warn' : '❌ fail'
  return <span className="text-2xs text-ink-3 shrink-0">{label}</span>
}

function summarize(sync: SyncOut): string {
  const plan = kindOf(sync.report.plan)
  const counts = plan?.summary as Record<string, number> | undefined
  const imported = kindOf(sync.report.import)
  const bits: string[] = []
  if (counts) bits.push(`plan +${counts.add ?? 0} ~${counts.change ?? 0} -${counts.destroy ?? 0}`)
  if (imported?.proposalId) bits.push(`proposal ${String(imported.proposalId)}`)
  if (sync.report.status === 'failed')
    bits.push(String(kindOf(sync.report.error)?.message ?? 'failed'))
  return bits.join(' · ') || 'queued'
}

function kindOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function SyncReport({ org, syncId }: { org: string; syncId: string | null }) {
  const { data: sync, isLoading } = useQuery({
    ...syncQuery(org, syncId ?? ''),
    enabled: Boolean(syncId),
  })
  const { data: markdown } = useQuery({
    ...commentQuery(org, syncId ?? ''),
    enabled: Boolean(syncId) && (sync?.status === 'succeeded' || sync?.status === 'failed'),
  })
  const [tab, setTab] = useState<'report' | 'comment'>('report')
  if (!syncId) {
    return <p className="text-ink-3 p-4">Pick a sync to read its report.</p>
  }
  if (isLoading || !sync) {
    return (
      <p className="text-ink-3 flex items-center gap-2 p-4">
        <Loader2 className="size-4 animate-spin" /> Loading the report…
      </p>
    )
  }
  const report = sync.report ?? {}
  const agent = kindOf(report.agent)
  const fix = kindOf(report.fixPr)
  const changes = Array.isArray(agent?.filesChanged)
    ? (agent.filesChanged as Record<string, unknown>[])
    : []
  return (
    <div data-testid="git-sync-report">
      <div className="border-border-subtle flex items-center gap-2 border-b px-3 py-2">
        <Button
          size="sm"
          variant={tab === 'report' ? 'secondary' : 'ghost'}
          onClick={() => setTab('report')}
        >
          Report
        </Button>
        <Button
          size="sm"
          variant={tab === 'comment' ? 'secondary' : 'ghost'}
          onClick={() => setTab('comment')}
        >
          PR comment
        </Button>
        <span className="text-ink-3 text-2xs ml-auto font-mono">{sync.id}</span>
      </div>
      {tab === 'report' ? (
        <dl className="grid gap-x-4 gap-y-2 p-3 text-sm sm:grid-cols-2">
          <Row label="Status" value={sync.status} />
          <Row label="Verdict" value={sync.verdict ?? '—'} />
          <Row label="Commit" value={sync.commitSha?.slice(0, 12) ?? '—'} mono />
          <Row label="Branch" value={sync.branch ?? '—'} />
          {agent ? <Row label="Agent" value={String(agent.status ?? '—')} /> : null}
          {agent?.runId ? <Row label="Agent run" value={String(agent.runId)} mono /> : null}
          {changes.length > 0 && (
            <div className="sm:col-span-2">
              <dt className="text-ink-3 text-2xs uppercase">Agent changes</dt>
              <dd className="font-mono text-xs">
                {changes.map((item) => (
                  <div key={String(item.path)}>
                    {String(item.path)} (+{String(item.added ?? 0)}/-{String(item.removed ?? 0)})
                  </div>
                ))}
              </dd>
            </div>
          )}
          {fix && (
            <div className="sm:col-span-2">
              <dt className="text-ink-3 text-2xs uppercase">Fix pull request</dt>
              <dd>
                {fix.url ? (
                  <a
                    className="text-accent underline"
                    href={String(fix.url)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    #{String(fix.number)} on {String(fix.branch)}
                  </a>
                ) : (
                  <span className="text-ink-3">{String(fix.reason ?? 'not opened')}</span>
                )}
              </dd>
            </div>
          )}
          {report.error ? (
            <div className="sm:col-span-2">
              <dt className="text-danger text-2xs uppercase">Error</dt>
              <dd className="text-danger text-sm">{String(kindOf(report.error)?.message ?? '')}</dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <div className="p-3">
          {markdown ? (
            <MarkdownText text={markdown} />
          ) : (
            <p className="text-ink-3">The sync has not finished.</p>
          )}
        </div>
      )}
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-ink-3 text-2xs uppercase">{label}</dt>
      <dd className={mono ? 'font-mono text-xs' : ''}>{value}</dd>
    </div>
  )
}

function BindingCard({
  repository,
  onDisconnect,
}: {
  repository: RepositoryOut
  onDisconnect: () => void
}) {
  const canManage = usePermission('connect')
  return (
    <section className="border-border-subtle rounded-lg border p-4" data-testid="git-binding">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-medium">
            <GitBranch className="size-4" /> {repository.fullName}
          </h2>
          <p className="text-ink-3 text-sm">
            root <span className="font-mono">{repository.rootPath}</span> · branches{' '}
            <span className="font-mono">{repository.branches.join(', ')}</span> · folders{' '}
            <span className="font-mono">{repository.rootPaths.join(', ')}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{repository.provider}</Badge>
          {canManage && (
            <Button size="sm" variant="ghost" onClick={onDisconnect}>
              <Unplug className="mr-1 size-3.5" /> Disconnect
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}

function PullRequests({ org }: { org: string }) {
  const { data } = useQuery(pullRequestsQuery(org))
  if (!data?.length) return null
  return (
    <section className="space-y-2">
      <h2 className="font-medium">Pull requests</h2>
      <ul
        className="divide-border-subtle border-border-subtle divide-y rounded-lg border"
        data-testid="git-pulls"
      >
        {data.map((pull: PullRequestOut) => (
          <li key={pull.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="min-w-0">
              {pull.url ? (
                <a
                  className="text-accent underline"
                  href={pull.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  #{pull.number} {pull.branch}
                </a>
              ) : (
                <span>
                  #{pull.number} {pull.branch}
                </span>
              )}
              <span className="text-ink-3"> → {pull.baseBranch}</span>
            </span>
            <span className="text-2xs text-ink-3 flex items-center gap-2">
              {pull.versionId && <span>version {pull.versionId}</span>}
              <Badge variant="outline">{pull.state}</Badge>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function GitScreen({ architectureId }: { architectureId: string }) {
  const org = useSession((s) => s.org)
  const bindingState = useBinding(architectureId)
  const { data: syncs } = useQuery(syncsQuery(architectureId))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const syncId = selectedId ?? syncs?.[0]?.id ?? null
  const startSync = useStartSync(architectureId)
  const disconnect = useDisconnectRepository(architectureId)

  const orgSlug = org?.slug ?? ''

  const onPull = () => {
    startSync.mutate(undefined, {
      onSuccess: () => toast.success('Sync started'),
      onError: (error) =>
        toast.error(isApiError(error) ? error.message : 'Could not start the sync'),
    })
  }

  return (
    <Page
      title="Git"
      description="The repository bound to this architecture, kept in sync both ways: merges come in as versions or proposals, applied versions go out as one rolling pull request."
      actions={
        bindingState.data ? (
          <Button size="sm" onClick={onPull} disabled={startSync.isPending}>
            {startSync.isPending ? (
              <Loader2 className="mr-1 size-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1 size-4" />
            )}
            Pull now
          </Button>
        ) : null
      }
    >
      {bindingState.isLoading ? (
        <p className="text-ink-3">Loading the binding…</p>
      ) : (
        <div className="space-y-6">
          {bindingState.data ? (
            <BindingCard
              repository={bindingState.data}
              onDisconnect={() =>
                disconnect.mutate(undefined, {
                  onSuccess: () => toast.success('Repository disconnected'),
                  onError: () => toast.error('Could not disconnect'),
                })
              }
            />
          ) : (
            <ConnectPanel architectureId={architectureId} />
          )}

          {bindingState.data && <SyncStateCard architectureId={architectureId} />}
          {bindingState.data && <OnboardingPanel architectureId={architectureId} />}

          {bindingState.data && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
              <section className="border-border-subtle rounded-lg border">
                <h2 className="border-border-subtle border-b px-3 py-2 font-medium">Syncs</h2>
                <SyncHistory
                  architectureId={architectureId}
                  selected={syncId}
                  onSelect={setSelectedId}
                />
              </section>
              <section className="border-border-subtle rounded-lg border">
                <SyncReport org={orgSlug} syncId={syncId} />
              </section>
            </div>
          )}

          {orgSlug && <PullRequests org={orgSlug} />}
        </div>
      )}
    </Page>
  )
}

/** The binding read, tolerant of a 404 (kept here so the screen has one data source). */
function useBinding(architectureId: string) {
  const query = useMemo(() => bindingQuery(architectureId), [architectureId])
  return useQuery(query)
}

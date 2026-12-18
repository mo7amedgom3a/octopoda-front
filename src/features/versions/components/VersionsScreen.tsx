import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Code2, History, Undo2 } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page } from '@/components/layout'
import { RelativeTime } from '@/components/data'
import type { KindOut } from '@/shared/api/sdk'
import { syncStateQuery } from '@/features/git'
import { costHistoryQuery } from '@/features/insights'
import { catalogQuery } from '@/shared/api/catalog'
import { usePermission } from '@/shared/auth/permissions'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import {
  findingsDeltaQuery,
  prCommentQuery,
  versionDiffQuery,
  versionGraphQuery,
  versionListQuery,
} from '../api/queries'
import { useRestoreVersion } from '../api/mutations'
import { layoutVersionFlow, toGraphData } from '../lib/graph'
import { versionAuthor, versionSource } from '../lib/presentation'
import type { Version } from '../types'
import { DiffPanel } from './DiffPanel'
import { ExportButton } from './ExportButton'
import { FindingsDeltaPanel } from './FindingsDeltaPanel'
import { PrCommentPanel } from './PrCommentPanel'
import { RestoreDialog } from './RestoreDialog'
import { VersionCanvas } from './VersionCanvas'
import { VersionTimeline } from './VersionTimeline'

// Monaco is heavy: load the preview only when the dialog opens.
const TerraformPreview = lazy(() =>
  import('./TerraformPreview').then((module) => ({ default: module.TerraformPreview })),
)

export interface VersionsSearch {
  from?: string
  to?: string
}

/** Accept a public id, a label (`v3`) or a number (`3`) in the URL. */
function findVersion(versions: Version[], ref: string | undefined): Version | null {
  if (!ref) return null
  return (
    versions.find(
      (version) =>
        version.id === ref ||
        version.label === ref ||
        String(version.seq) === ref.replace(/^v/i, ''),
    ) ?? null
  )
}

/** The version history: pick a target and a base, compare, then restore as a proposal. */
export function VersionsScreen({
  architectureId,
  search,
  onSearch,
}: {
  architectureId: string
  search: VersionsSearch
  onSearch: (next: VersionsSearch) => void
}) {
  const navigate = useNavigate()
  const catalog = useQuery(catalogQuery())
  const history = useQuery(costHistoryQuery(architectureId, 100))
  const gitState = useQuery(syncStateQuery(architectureId))
  const exported =
    gitState.data?.lastExported && gitState.data.lastExportedSha
      ? { versionId: gitState.data.lastExported.versionId, sha: gitState.data.lastExportedSha }
      : null
  const costs = useMemo(
    () =>
      new Map(
        (history.data?.data ?? [])
          .filter((p) => p.totalCents != null)
          .map((p) => [p.versionId, p.totalCents as number]),
      ),
    [history.data],
  )
  const versions = useInfiniteQuery(versionListQuery(architectureId))
  const all = useMemo(
    () => versions.data?.pages.flatMap((page) => page.data) ?? [],
    [versions.data],
  )
  const canRestore = usePermission('edit')
  const restore = useRestoreVersion(architectureId)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [restoreError, setRestoreError] = useState<unknown>(null)

  const to = useMemo(() => findVersion(all, search.to) ?? all[0] ?? null, [all, search.to])
  const from = useMemo(() => {
    if (!to) return null
    const older = all.filter((version) => version.seq < to.seq)
    return findVersion(older, search.from) ?? older[0] ?? null
  }, [all, search.from, to])

  const graphTo = useQuery({
    ...versionGraphQuery(architectureId, to?.id ?? ''),
    enabled: Boolean(to),
  })
  const graphFrom = useQuery({
    ...versionGraphQuery(architectureId, from?.id ?? ''),
    enabled: Boolean(from && to && from.id !== to.id),
  })
  const diff = useQuery({
    ...versionDiffQuery(architectureId, from?.seq ?? 0, to?.seq ?? 0),
    enabled: Boolean(from && to && from.seq < to.seq),
  })
  const delta = useQuery({
    ...findingsDeltaQuery(architectureId, from?.id ?? '', to?.id ?? ''),
    enabled: Boolean(from && to && from.id !== to.id),
  })
  const prComment = useQuery({
    ...prCommentQuery(architectureId, from?.id ?? '', to?.id ?? ''),
    enabled: Boolean(from && to && from.seq < to.seq),
  })

  const toGraph = useMemo(() => (graphTo.data ? toGraphData(graphTo.data) : null), [graphTo.data])
  const fromGraph = useMemo(
    () => (graphFrom.data ? toGraphData(graphFrom.data) : null),
    [graphFrom.data],
  )

  const flow = useQuery({
    queryKey: [
      'versions',
      architectureId,
      'flow',
      to?.id ?? 'none',
      from?.id ?? 'none',
      diff.data ? `${diff.data.fromSeq}:${diff.data.toSeq}` : 'nodiff',
      // `fromGraph` loads in parallel with the diff; a changed timestamp must re-run the layout
      // so removed ghosts appear as soon as the base graph is known.
      graphFrom.dataUpdatedAt,
      catalog.dataUpdatedAt,
    ],
    queryFn: () =>
      layoutVersionFlow({
        to: toGraph!,
        from: fromGraph,
        diff: diff.data,
        catalog: catalog.data as ReadonlyMap<string, KindOut>,
      }),
    enabled: Boolean(toGraph && catalog.data),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  })

  const older = to ? all.filter((version) => version.seq < to.seq) : []
  const isHead = Boolean(to && all[0]?.id === to.id)

  function selectTo(version: Version) {
    const previous = all.find((item) => item.seq < version.seq)
    onSearch({ to: version.id, from: previous?.id })
  }

  function onToChange(id: string) {
    const next = all.find((version) => version.id === id)
    if (next) selectTo(next)
  }

  function submitRestore(title: string) {
    if (!to) return
    setRestoreError(null)
    restore.mutate(
      { versionId: to.id, title },
      {
        onSuccess: (result) => {
          setRestoreOpen(false)
          toast.success('Proposal ready to review', {
            description: `Restoring ${to.label} did not change the head.`,
          })
          void navigate({
            to: '/architectures/$architectureId',
            params: { architectureId },
            search: { proposal: result.proposalId },
          })
        },
        onError: (error) => setRestoreError(error),
      },
    )
  }

  return (
    <Page
      title="Versions"
      description="Immutable history. Compare a version with an older one, inspect the graph and its findings, then restore it as a proposal."
    >
      {versions.isPending ? (
        <ListSkeleton rows={6} />
      ) : versions.isError ? (
        <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState
          icon={History}
          title="No versions yet"
          description="A version is created whenever a change is accepted or a plan is imported."
          action={
            <Button asChild variant="outline" size="sm">
              <Link to="/architectures/$architectureId" params={{ architectureId }}>
                Open the canvas
              </Link>
            </Button>
          }
          className="rounded-lg border border-dashed py-16"
        />
      ) : to ? (
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="min-w-0 lg:sticky lg:top-4">
            <VersionTimeline
              exported={exported}
              costs={costs}
              currency={history.data?.currency}
              versions={all}
              from={from}
              to={to}
              onSelect={selectTo}
              hasMore={Boolean(versions.hasNextPage)}
              loadingMore={versions.isFetchingNextPage}
              onLoadMore={() => void versions.fetchNextPage()}
            />
          </div>

          <div className="min-w-0 space-y-4">
            <section
              className="bg-surface space-y-2 rounded-lg border p-3"
              data-testid="version-compare"
            >
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <label htmlFor="version-from" className="text-2xs text-ink-4 uppercase">
                    From
                  </label>
                  <Select
                    value={from?.id ?? 'none'}
                    onValueChange={(id) => onSearch({ from: id === 'none' ? undefined : id })}
                    disabled={older.length === 0}
                  >
                    <SelectTrigger
                      id="version-from"
                      aria-label="From version"
                      className="w-[180px]"
                    >
                      <SelectValue placeholder="No older version" />
                    </SelectTrigger>
                    <SelectContent>
                      {older.length === 0 ? (
                        <SelectItem value="none">No older version</SelectItem>
                      ) : (
                        older.map((version) => (
                          <SelectItem key={version.id} value={version.id}>
                            {version.label}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <span className="text-ink-4 mb-2 text-sm" aria-hidden>
                  →
                </span>
                <div className="space-y-1">
                  <label htmlFor="version-to" className="text-2xs text-ink-4 uppercase">
                    To
                  </label>
                  <Select value={to.id} onValueChange={onToChange}>
                    <SelectTrigger id="version-to" aria-label="To version" className="w-[180px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {all.map((version) => (
                        <SelectItem key={version.id} value={version.id}>
                          {version.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setPreviewOpen(true)}
                    data-testid="preview-terraform"
                  >
                    <Code2 className="size-4" />
                    Preview
                  </Button>
                  <ExportButton
                    architectureId={architectureId}
                    versionId={to.id}
                    label={to.label}
                  />
                  {canRestore && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setRestoreError(null)
                        setRestoreOpen(true)
                      }}
                      disabled={restore.isPending || isHead}
                      title={isHead ? 'The head already matches this version' : undefined}
                    >
                      <Undo2 className="size-4" />
                      Restore {to.label}
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-2xs text-ink-3 flex flex-wrap items-center gap-1.5">
                <span className="text-ink-2 font-medium">{versionSource(to)}</span>
                <span aria-hidden>·</span>
                <span>{versionAuthor(to)}</span>
                <span aria-hidden>·</span>
                <RelativeTime value={to.createdAt} />
                <span aria-hidden>·</span>
                <span className="font-mono" title={to.graphHash}>
                  {to.graphHash.slice(0, 10)}
                </span>
                {from && (
                  <>
                    <span aria-hidden>·</span>
                    <span>
                      compared with {from.label} ({versionSource(from)})
                    </span>
                  </>
                )}
              </p>
            </section>

            <VersionCanvas
              flow={flow.data}
              loading={flow.isPending || graphTo.isPending}
              error={graphTo.error ?? graphFrom.error ?? flow.error}
              onRetry={() => {
                void graphTo.refetch()
                void graphFrom.refetch()
                void flow.refetch()
              }}
              from={from}
              to={to}
              flowKey={flow.dataUpdatedAt}
            />

            <div className="grid items-start gap-4 xl:grid-cols-2">
              <DiffPanel
                diff={diff.data}
                loading={diff.isPending}
                error={diff.error}
                onRetry={() => void diff.refetch()}
                from={from}
                to={to}
                toGraph={toGraph}
                fromGraph={fromGraph}
                catalog={catalog.data ?? new Map()}
              />
              <FindingsDeltaPanel
                architectureId={architectureId}
                delta={delta.data}
                loading={delta.isPending}
                error={delta.error}
                onRetry={() => void delta.refetch()}
                from={from}
                to={to}
              />
            </div>
            <PrCommentPanel
              markdown={prComment.data?.markdown}
              loading={prComment.isPending}
              error={prComment.error}
              onRetry={() => void prComment.refetch()}
              from={from}
              to={to}
            />
          </div>
        </div>
      ) : null}

      {previewOpen && to && (
        <Suspense fallback={null}>
          <TerraformPreview
            architectureId={architectureId}
            versionId={to.id}
            label={to.label}
            open
            onOpenChange={setPreviewOpen}
          />
        </Suspense>
      )}

      {restoreOpen && to && (
        <RestoreDialog
          version={to}
          submitting={restore.isPending}
          error={restoreError}
          onClose={() => setRestoreOpen(false)}
          onSubmit={submitRestore}
        />
      )}
    </Page>
  )
}

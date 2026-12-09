import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { formatCents, RelativeTime } from '@/components/data'
import { cn } from '@/shared/lib/utils'

import { versionAuthor, versionSource } from '../lib/presentation'
import type { Version } from '../types'

/** Newest first. Clicking a version compares it with the version just before it. */
export function VersionTimeline({
  versions,
  from,
  to,
  onSelect,
  hasMore,
  loadingMore,
  onLoadMore,
  costs,
  currency = 'USD',
  exported,
}: {
  versions: Version[]
  from: Version | null
  to: Version | null
  onSelect: (version: Version) => void
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  /** Saved monthly estimate per version id, where one exists. */
  costs?: Map<string, number>
  currency?: string
  /** The version last pushed to git and its commit (two-way sync), if any. */
  exported?: { versionId: string; sha: string } | null
}) {
  return (
    <section
      className="bg-surface overflow-hidden rounded-lg border"
      data-testid="version-timeline"
    >
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h2 className="text-sm font-medium">History</h2>
        <span className="text-2xs text-ink-3 tabular">{versions.length}</span>
      </div>
      <ol className="divide-y">
        {versions.map((version, index) => {
          const isTo = version.id === to?.id
          const isFrom = version.id === from?.id
          return (
            <li key={version.id}>
              <button
                type="button"
                onClick={() => onSelect(version)}
                aria-pressed={isTo}
                className={cn(
                  'group hover:bg-muted flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors',
                  isTo && 'bg-blue-bg/40 hover:bg-blue-bg/50',
                  isFrom && !isTo && 'bg-sunken',
                )}
              >
                <span
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full border-2',
                    isTo
                      ? 'border-blue-solid bg-blue-solid'
                      : isFrom
                        ? 'border-blue-solid bg-surface'
                        : 'border-border-strong bg-surface',
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="text-sm font-medium">{version.label}</span>
                    {index === 0 && (
                      <span className="text-2xs text-ink-4 rounded-full border px-1.5">head</span>
                    )}
                    {isFrom && (
                      <span className="text-2xs text-blue-fg bg-blue-bg rounded-full px-1.5">
                        from
                      </span>
                    )}
                    {isTo && (
                      <span className="text-2xs text-blue-fg bg-blue-bg rounded-full px-1.5">
                        to
                      </span>
                    )}
                    {costs?.has(version.id) && (
                      <span
                        className="tabular text-ink-2 ml-auto text-xs"
                        title="Saved monthly estimate"
                      >
                        {formatCents(costs.get(version.id)!, currency)}/mo
                      </span>
                    )}
                  </span>
                  <span className="text-ink-3 block truncate text-xs">
                    {versionSource(version)}
                  </span>
                  <span className="text-2xs text-ink-4 flex flex-wrap items-center gap-1">
                    {version.sourceCommit && (
                      <CommitChip direction="in" sha={version.sourceCommit} />
                    )}
                    {exported?.versionId === version.id && (
                      <CommitChip direction="out" sha={exported.sha} />
                    )}
                    <span>{versionAuthor(version)}</span>
                    <span aria-hidden>·</span>
                    <RelativeTime value={version.createdAt} />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {hasMore && (
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={onLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading…' : 'Load older versions'}
          </Button>
        </div>
      )}
    </section>
  )
}

/** A version's git commit: ↓ it came from git (a merge), ↑ it was pushed to git. */
function CommitChip({ direction, sha }: { direction: 'in' | 'out'; sha: string }) {
  const Icon = direction === 'in' ? ArrowDownToLine : ArrowUpFromLine
  return (
    <span
      className="bg-sunken text-ink-2 inline-flex items-center gap-0.5 rounded-full px-1.5 font-mono"
      title={direction === 'in' ? `From git commit ${sha}` : `Pushed to git as ${sha}`}
      data-testid={`commit-chip-${direction}`}
    >
      <Icon className="size-3" aria-hidden />
      {sha.slice(0, 7)}
    </span>
  )
}

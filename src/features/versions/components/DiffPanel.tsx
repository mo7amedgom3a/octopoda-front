import { ArrowRight } from 'lucide-react'

import { ErrorState, ListSkeleton } from '@/components/feedback'
import type { KindOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import type { GraphData } from '@/stores/graph'

import { describeDiff } from '../lib/graph'
import type { DiffKind, Version, VersionDiff } from '../types'

const STYLE: Record<DiffKind, { label: string; dot: string; text: string }> = {
  added: { label: 'Added', dot: 'bg-diff-added', text: 'text-diff-added-fg' },
  changed: { label: 'Changed', dot: 'bg-diff-changed', text: 'text-diff-changed-fg' },
  removed: { label: 'Removed', dot: 'bg-diff-removed', text: 'text-diff-removed-fg' },
}

/** The change list beside the canvas: components first, then connections. */
export function DiffPanel({
  diff,
  loading,
  error,
  onRetry,
  from,
  to,
  toGraph,
  fromGraph,
  catalog,
}: {
  diff: VersionDiff | undefined
  loading: boolean
  error: unknown
  onRetry: () => void
  from: Version | null
  to: Version | null
  toGraph: GraphData | null
  fromGraph: GraphData | null
  catalog: ReadonlyMap<string, KindOut>
}) {
  const described = describeDiff(diff, toGraph, fromGraph, catalog)
  const counts: Record<DiffKind, number> = { added: 0, changed: 0, removed: 0 }
  for (const item of [...described.components, ...described.connections]) counts[item.change] += 1
  const empty = described.components.length === 0 && described.connections.length === 0

  return (
    <section className="bg-surface rounded-lg border p-3" data-testid="version-diff">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium">Graph diff</h2>
        {from && to && (
          <span className="text-2xs text-ink-3">
            {from.label} → {to.label}
          </span>
        )}
        {diff && !empty && (
          <span className="text-2xs ml-auto flex items-center gap-2 font-medium">
            {(['added', 'changed', 'removed'] as const).map((kind) => (
              <span key={kind} className={cn('flex items-center gap-1', STYLE[kind].text)}>
                <span className={cn('size-1.5 rounded-full', STYLE[kind].dot)} aria-hidden />
                {counts[kind]} {STYLE[kind].label.toLowerCase()}
              </span>
            ))}
          </span>
        )}
      </div>

      {!from ? (
        <p className="text-ink-3 mt-2 text-xs">
          Pick an older version to compare the graph and its findings.
        </p>
      ) : error ? (
        <div className="mt-2">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading || !diff ? (
        <div className="mt-2">
          <ListSkeleton rows={4} />
        </div>
      ) : empty ? (
        <p className="text-ink-3 mt-2 text-xs">
          No component or connection changes between {from.label} and {to?.label ?? 'this version'}.
        </p>
      ) : (
        <div className="mt-3 space-y-4">
          {described.components.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-2xs text-ink-4 font-medium tracking-wide uppercase">
                Components · {described.components.length}
              </p>
              <ul className="space-y-1">
                {described.components.map((item) => (
                  <li
                    key={`${item.change}:${item.id}`}
                    data-testid="diff-component"
                    className="flex min-w-0 items-center gap-2 text-xs"
                  >
                    <span
                      className={cn('size-1.5 shrink-0 rounded-full', STYLE[item.change].dot)}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                    <span className="text-2xs text-ink-4 shrink-0 truncate">{item.kindLabel}</span>
                    <span className={cn('text-2xs shrink-0', STYLE[item.change].text)}>
                      {STYLE[item.change].label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {described.connections.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-2xs text-ink-4 font-medium tracking-wide uppercase">
                Connections · {described.connections.length}
              </p>
              <ul className="space-y-1">
                {described.connections.map((item) => (
                  <li
                    key={`${item.change}:${item.id}`}
                    data-testid="diff-connection"
                    className="flex min-w-0 items-center gap-2 text-xs"
                  >
                    <span
                      className={cn('size-1.5 shrink-0 rounded-full', STYLE[item.change].dot)}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {item.fromName}
                      <ArrowRight className="text-ink-4 mx-1 inline size-3" aria-label="to" />
                      {item.toName}
                    </span>
                    <span className="text-2xs text-ink-4 shrink-0">{item.intent}</span>
                    <span className={cn('text-2xs shrink-0', STYLE[item.change].text)}>
                      {STYLE[item.change].label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

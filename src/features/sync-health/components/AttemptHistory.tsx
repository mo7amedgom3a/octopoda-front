import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { IdChip, RelativeTime } from '@/components/data'
import { ErrorState, ListSkeleton } from '@/components/feedback'
import type { AdapterHealthOut, AttemptOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import { syncAttemptsQuery } from '../api/queries'

const ALL = 'all'

const STATUS_TONE: Record<string, string> = {
  succeeded: 'bg-diff-added-bg text-diff-added-fg',
  failed: 'bg-diff-removed-bg text-diff-removed-fg',
  running: 'bg-sunken text-ink-2',
}

/** Every adapter run for the project, newest first; a row opens to its warnings, error and change set. */
export function AttemptHistory({
  projectId,
  adapters,
}: {
  projectId: string
  adapters: AdapterHealthOut[]
}) {
  const [component, setComponent] = useState(ALL)
  const attempts = useInfiniteQuery(
    syncAttemptsQuery(projectId, component === ALL ? undefined : component),
  )
  const rows = attempts.data?.pages.flatMap((page) => page.data) ?? []
  const names = new Map(adapters.map((adapter) => [adapter.component, adapter.displayName]))

  return (
    <div className="space-y-2" data-testid="sync-attempts">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Attempt history</h3>
        <Select value={component} onValueChange={setComponent}>
          <SelectTrigger size="sm" className="ml-auto w-48" aria-label="Adapter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All adapters</SelectItem>
            {adapters.map((adapter) => (
              <SelectItem key={adapter.component} value={adapter.component}>
                {adapter.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {attempts.isPending ? (
        <ListSkeleton rows={3} />
      ) : attempts.error ? (
        <ErrorState error={attempts.error} onRetry={() => void attempts.refetch()} />
      ) : rows.length === 0 ? (
        <p className="text-ink-3 text-sm">
          {component === ALL
            ? 'No adapter has run for this project yet.'
            : 'This adapter has not run yet.'}
        </p>
      ) : (
        <>
          <ol className="bg-surface divide-y rounded-lg border">
            {rows.map((attempt) => (
              <AttemptRow
                key={attempt.id}
                attempt={attempt}
                name={names.get(attempt.component) ?? attempt.component}
              />
            ))}
          </ol>
          {attempts.hasNextPage && (
            <Button
              variant="outline"
              size="xs"
              disabled={attempts.isFetchingNextPage}
              onClick={() => void attempts.fetchNextPage()}
            >
              {attempts.isFetchingNextPage ? 'Loading…' : 'Load older attempts'}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function AttemptRow({ attempt, name }: { attempt: AttemptOut; name: string }) {
  const [open, setOpen] = useState(false)
  const { warnings, error } = details(attempt.error)
  const expandable =
    warnings.length > 0 || error !== null || attempt.changeSetId || attempt.evidenceIds.length > 0
  const seconds = attempt.finishedAt
    ? Math.max(0, (Date.parse(attempt.finishedAt) - Date.parse(attempt.startedAt)) / 1000)
    : null

  return (
    <li className="text-sm" data-testid="sync-attempt">
      <button
        type="button"
        className="hover:bg-muted flex w-full flex-wrap items-center gap-3 px-3 py-2 text-left disabled:cursor-default disabled:hover:bg-transparent"
        onClick={() => setOpen((value) => !value)}
        disabled={!expandable}
        aria-expanded={expandable ? open : undefined}
      >
        <ChevronRight
          className={cn(
            'text-ink-4 size-3.5 transition-transform',
            open && 'rotate-90',
            !expandable && 'opacity-0',
          )}
          aria-hidden
        />
        <span
          className={cn(
            'text-2xs rounded-full px-1.5 py-0.5 font-medium',
            STATUS_TONE[attempt.status] ?? 'bg-sunken text-ink-3',
          )}
        >
          {attempt.status}
        </span>
        <span className="font-medium">{name}</span>
        <span className="text-ink-3 text-xs">{attempt.trigger}</span>
        {warnings.length > 0 && (
          <span className="text-amber-fg text-xs">
            {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'}
          </span>
        )}
        <span className="text-ink-3 ml-auto text-xs">
          {seconds !== null && <span className="tabular mr-2">{formatSeconds(seconds)}</span>}
          <RelativeTime value={attempt.startedAt} />
        </span>
      </button>
      {open && expandable && (
        <div className="bg-sunken/40 space-y-2 border-t px-9 py-2 text-xs">
          {error && (
            <p className="text-diff-removed-fg">
              <span className="font-mono">{error.code}</span>
              {error.message && <> · {error.message}</>}
            </p>
          )}
          {warnings.length > 0 && (
            <ul className="text-amber-fg list-disc space-y-0.5 pl-4">
              {warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          )}
          {attempt.changeSetId && (
            <p className="flex items-center gap-2">
              <span className="text-ink-3">Change set</span>
              <IdChip value={attempt.changeSetId} />
            </p>
          )}
          {attempt.evidenceIds.length > 0 && (
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-ink-3">Evidence</span>
              {attempt.evidenceIds.map((id) => (
                <IdChip key={id} value={id} />
              ))}
            </p>
          )}
        </div>
      )}
    </li>
  )
}

/** A finished run stores `{warnings}`; a failed one `{code, message, …}`. */
function details(raw: AttemptOut['error']) {
  if (!raw) return { warnings: [] as string[], error: null }
  const warnings = Array.isArray(raw.warnings) ? raw.warnings.map(String) : []
  const code = typeof raw.code === 'string' ? raw.code : null
  const message = typeof raw.message === 'string' ? raw.message : null
  return { warnings, error: code || message ? { code: code ?? 'error', message } : null }
}

function formatSeconds(seconds: number) {
  if (seconds < 1) return '<1 s'
  if (seconds < 90) return `${Math.round(seconds)} s`
  return `${Math.round(seconds / 60)} min`
}

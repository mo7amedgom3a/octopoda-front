import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'

import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { SEVERITY, type SeverityLevel } from '@/components/status/styles'
import { StatusBadge } from '@/components/status'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import type { FindingPageOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { findingLocation, findingStatus, findingToolLine, severityLabel } from '../lib/presentation'
import type { SeverityValue } from '../api/queries'
import { TargetLink } from './TargetLink'

const FILTERS: SeverityValue[] = ['critical', 'high', 'medium', 'low', 'info']

/**
 * The findings section (FE-08): one filter row that doubles as the summary, then the table. The
 * server filters by severity; the counts always describe the whole version, not the filtered view.
 */
export function FindingsPanel({
  arcId,
  severity,
  onSeverity,
  query,
  onOpen,
  scanned,
  scanFailed,
}: {
  arcId: string
  severity?: SeverityValue
  onSeverity: (severity: SeverityValue | undefined) => void
  query: UseInfiniteQueryResult<InfiniteData<FindingPageOut>>
  onOpen: (findingId: string) => void
  scanned: boolean
  /** The last scan ended without evidence (e.g. a required tool failed). */
  scanFailed?: boolean
}) {
  const page = query.data?.pages[0]
  const summary = page?.summary
  const rows = query.data?.pages.flatMap((item) => item.data) ?? []

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={severity === undefined}
          onClick={() => onSeverity(undefined)}
          className={cn(
            'text-2xs inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 font-medium',
            severity === undefined ? 'bg-ink text-surface' : 'bg-muted text-ink-2 hover:bg-border',
          )}
        >
          All
          <span className="tabular">{summary?.total ?? 0}</span>
        </button>
        {FILTERS.map((value) => {
          const style = SEVERITY[value as SeverityLevel]
          const Icon = style.icon
          const count = summary?.[value] ?? 0
          const active = severity === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onSeverity(active ? undefined : value)}
              className={cn(
                'text-2xs inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 font-medium',
                active ? style.chip : 'bg-muted text-ink-2 hover:bg-border',
                active && 'ring-ink/20 ring-1',
              )}
            >
              <Icon className={cn('size-3', !active && style.tone)} aria-hidden />
              {severityLabel(value)}
              <span className="tabular">{count}</span>
            </button>
          )
        })}
        {(summary?.orphaned ?? 0) > 0 && (
          <span className="text-2xs text-ink-4">{summary?.orphaned} orphaned</span>
        )}
        {(summary?.unmapped ?? 0) > 0 && (
          <span className="text-2xs text-ink-4">{summary?.unmapped} unmapped</span>
        )}
      </div>

      {query.isError ? (
        <ErrorState compact error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <ListSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={
            scanned
              ? 'No open findings'
              : scanFailed
                ? 'No findings from that scan'
                : 'Not scanned yet'
          }
          description={
            scanned
              ? severity
                ? `No ${severityLabel(severity).toLowerCase()} findings for this version.`
                : 'The scanners found nothing on this version.'
              : scanFailed
                ? 'The scan failed before a scanner reported. Open its steps above.'
                : 'Run a scan to check this version with Checkov, Trivy and TFLint.'
          }
          className="rounded-lg border border-dashed py-10"
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">Severity</TableHead>
                  <TableHead className="w-[180px]">Rule</TableHead>
                  <TableHead>Finding</TableHead>
                  <TableHead className="w-[190px]">Target</TableHead>
                  <TableHead className="w-[150px]">Location</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((finding) => {
                  const status = findingStatus(finding)
                  return (
                    <TableRow
                      key={finding.id}
                      tabIndex={0}
                      className="cursor-pointer align-top"
                      aria-label={`${severityLabel(finding.severity)}: ${finding.title}`}
                      onClick={() => onOpen(finding.id)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        onOpen(finding.id)
                      }}
                    >
                      <TableCell>
                        <StatusBadge kind="severity" value={finding.severity} />
                      </TableCell>
                      <TableCell>
                        <span className="block font-mono text-xs">{finding.ruleId}</span>
                        <span className="text-2xs text-ink-4 block">
                          {findingToolLine(finding)}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal">
                        <span className="flex items-center gap-2">
                          <span className="line-clamp-2 text-sm font-medium">{finding.title}</span>
                          {status.tone === 'orphaned' && (
                            <Badge variant="secondary">{status.label}</Badge>
                          )}
                        </span>
                        <span className="text-ink-3 mt-0.5 line-clamp-2 text-xs">
                          {finding.message}
                        </span>
                      </TableCell>
                      <TableCell onClick={(event) => event.stopPropagation()}>
                        <TargetLink arcId={arcId} componentId={finding.componentId} />
                      </TableCell>
                      <TableCell className="text-2xs text-ink-3 whitespace-nowrap">
                        {findingLocation(finding) ?? '—'}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-2xs text-ink-4">
              {rows.length} of {summary?.total ?? rows.length} shown
            </p>
            {query.hasNextPage && (
              <Button
                variant="outline"
                size="xs"
                onClick={() => void query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
              >
                {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}

import { Link } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'

import { ErrorState, ListSkeleton } from '@/components/feedback'
import { StatusBadge } from '@/components/status/StatusBadge'
import { Button } from '@/shared/ui/button'

import type { FindingOut } from '@/shared/api/sdk'
import type { Version, VersionFindingsDelta } from '../types'

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const

function severityCounts(counts: Record<string, number>) {
  return SEVERITY_ORDER.filter((severity) => (counts[severity] ?? 0) > 0).map((severity) => (
    <StatusBadge key={severity} kind="severity" value={severity} count={counts[severity]} />
  ))
}

function FindingRow({
  finding,
  architectureId,
  versionId,
}: {
  finding: FindingOut
  architectureId: string
  versionId: string
}) {
  return (
    <li className="min-w-0">
      <Link
        to="/architectures/$architectureId/evidence"
        params={{ architectureId }}
        search={{ version: versionId, finding: finding.id }}
        className="hover:bg-muted flex min-w-0 items-start gap-2 rounded-md px-1.5 py-1"
      >
        <StatusBadge kind="severity" value={finding.severity} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium">{finding.title}</span>
          <span className="text-2xs text-ink-4 block truncate font-mono">{finding.ruleId}</span>
        </span>
      </Link>
    </li>
  )
}

/** New / fixed findings between two versions; incomplete scans are called out, never implied. */
export function FindingsDeltaPanel({
  architectureId,
  delta,
  loading,
  error,
  onRetry,
  from,
  to,
}: {
  architectureId: string
  delta: VersionFindingsDelta | undefined
  loading: boolean
  error: unknown
  onRetry: () => void
  from: Version | null
  to: Version | null
}) {
  const missing = delta
    ? [
        ...(delta.fromVersion.scanned ? [] : [{ version: from, scan: delta.fromVersion }]),
        ...(delta.toVersion.scanned ? [] : [{ version: to, scan: delta.toVersion }]),
      ].filter((item): item is { version: Version; scan: typeof delta.fromVersion } =>
        Boolean(item.version),
      )
    : []

  return (
    <section className="bg-surface rounded-lg border p-3" data-testid="findings-delta">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium">Findings delta</h2>
        {from && to && (
          <span className="text-2xs text-ink-3">
            {from.label} → {to.label}
          </span>
        )}
        {delta?.complete && (
          <span className="text-2xs text-ink-3 ml-auto flex flex-wrap items-center gap-1">
            <span className="text-diff-added-fg">+{delta.new.length} new</span>
            <span className="text-diff-removed-fg">−{delta.fixed.length} fixed</span>
          </span>
        )}
      </div>

      {!from ? (
        <p className="text-ink-3 mt-2 text-xs">
          Pick an older version to compare the findings recorded by their scans.
        </p>
      ) : error ? (
        <div className="mt-2">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading || !delta ? (
        <div className="mt-2">
          <ListSkeleton rows={3} />
        </div>
      ) : !delta.complete ? (
        <div className="mt-2 space-y-2">
          <div className="border-amber-solid/40 bg-amber-bg/40 flex items-start gap-2 rounded-md border p-2">
            <AlertTriangle className="text-amber-fg mt-0.5 size-3.5 shrink-0" aria-hidden />
            <div className="min-w-0 space-y-1">
              <p className="text-amber-fg text-xs font-medium">Not scanned yet</p>
              <p className="text-2xs text-ink-3">
                {missing.length === 0
                  ? 'A scan has not finished for one of these versions.'
                  : `${missing.map((item) => item.version.label).join(' and ')} ${
                      missing.length === 1 ? 'has' : 'have'
                    } no completed scan, so new and fixed findings cannot be compared.`}
              </p>
              {missing.map((item) => (
                <Button key={item.version.id} asChild variant="outline" size="xs">
                  <Link
                    to="/architectures/$architectureId/evidence"
                    params={{ architectureId }}
                    search={{ version: item.version.id }}
                  >
                    Scan {item.version.label}
                  </Link>
                </Button>
              ))}
            </div>
          </div>
          {delta.unchanged > 0 && (
            <p className="text-2xs text-ink-4">
              {delta.unchanged} unchanged from the scans that do exist.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {(delta.new.length > 0 || delta.fixed.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {severityCounts(delta.newBySeverity)}
              {severityCounts(delta.fixedBySeverity)}
              <span className="text-2xs text-ink-4">
                {delta.unchanged} unchanged · {delta.waived} waived
              </span>
            </div>
          )}

          {delta.new.length === 0 && delta.fixed.length === 0 ? (
            <p className="text-ink-3 text-xs">
              No new or fixed findings between {from.label} and {to?.label ?? 'this version'}.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {delta.new.length > 0 && (
                <div className="min-w-0 space-y-1">
                  <p className="text-2xs text-diff-added-fg font-medium tracking-wide uppercase">
                    New · {delta.new.length}
                  </p>
                  <ul className="space-y-0.5">
                    {delta.new.slice(0, 5).map((finding) => (
                      <FindingRow
                        key={finding.id}
                        finding={finding}
                        architectureId={architectureId}
                        versionId={to?.id ?? from.id}
                      />
                    ))}
                  </ul>
                  {delta.new.length > 5 && (
                    <Button variant="link" size="xs" asChild className="px-0">
                      <Link
                        to="/architectures/$architectureId/evidence"
                        params={{ architectureId }}
                        search={{ version: to?.id }}
                      >
                        {delta.new.length - 5} more in Evidence
                      </Link>
                    </Button>
                  )}
                </div>
              )}
              {delta.fixed.length > 0 && (
                <div className="min-w-0 space-y-1">
                  <p className="text-2xs text-diff-removed-fg font-medium tracking-wide uppercase">
                    Fixed · {delta.fixed.length}
                  </p>
                  <ul className="space-y-0.5">
                    {delta.fixed.slice(0, 5).map((finding) => (
                      <FindingRow
                        key={finding.id}
                        finding={finding}
                        architectureId={architectureId}
                        versionId={from.id}
                      />
                    ))}
                  </ul>
                  {delta.fixed.length > 5 && (
                    <Button variant="link" size="xs" asChild className="px-0">
                      <Link
                        to="/architectures/$architectureId/evidence"
                        params={{ architectureId }}
                        search={{ version: from.id }}
                      >
                        {delta.fixed.length - 5} more in Evidence
                      </Link>
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {delta.truncated && (
            <p className="text-2xs text-ink-4">
              This comparison hit the per-side finding cap; some rows are not shown.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2, ShieldCheck } from 'lucide-react'

import { ChartFrame, SeverityBar, StatRow, StatTile } from '@/components/charts'
import { RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { StatusBadge } from '@/components/status'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { useSession } from '@/stores/session.store'

import { orgSecurityQuery } from '../api/queries'
import { urgentCount } from '../lib/present'
import { ArchName } from './bits'

/** Findings across the org: totals, which architectures need attention, the noisiest rules. */
export function OrgSecurity() {
  const org = useSession((s) => s.org)
  const navigate = useNavigate()
  const sec = useQuery({
    ...orgSecurityQuery(org?.slug ?? ''),
    enabled: Boolean(org),
    // While a scan runs somewhere, refresh so its row settles when it finishes.
    refetchInterval: (query) =>
      query.state.data?.byArchitecture.some((row) => row.scanningRunId) ? 5_000 : false,
  })

  if (sec.isError) {
    return (
      <Page title="Security">
        <ErrorState error={sec.error} onRetry={() => void sec.refetch()} />
      </Page>
    )
  }
  if (sec.isPending) {
    return (
      <Page title="Security">
        <ListSkeleton rows={8} />
      </Page>
    )
  }
  const s = sec.data
  const openArc = (architectureId: string, severity?: string) =>
    void navigate({
      to: '/architectures/$architectureId/evidence',
      params: { architectureId },
      search: severity ? { severity: severity as never } : {},
    })

  return (
    <Page
      title="Security"
      description="Open findings from the latest scan of each architecture. Waived findings are counted apart."
    >
      <div className="space-y-6">
        <StatRow>
          <StatTile
            label="Critical + high"
            value={urgentCount(s.findings)}
            hint="Fix these first"
          />
          <StatTile label="Open findings" value={s.findings.total ?? 0} />
          <StatTile
            label="Scanned"
            value={`${s.scannedArchitectures}/${s.scannedArchitectures + s.unscannedArchitectures}`}
            hint={
              s.unscannedArchitectures ? `${s.unscannedArchitectures} never scanned` : 'All scanned'
            }
          />
          <StatTile
            label="Waived"
            value={s.waived}
            hint={
              s.expiringWaivers.length
                ? `${s.expiringWaivers.length} expire within 14 days`
                : 'None expiring soon'
            }
          />
        </StatRow>

        {s.scannedArchitectures === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="Nothing scanned yet"
            description="Run a scan from an architecture's Security page to see findings here."
            className="rounded-lg border border-dashed py-16"
          />
        ) : (
          <>
            <ChartFrame title="All open findings">
              <SeverityBar counts={s.findings} />
            </ChartFrame>

            <PageSection title="By architecture">
              <ul className="bg-surface divide-y rounded-lg border">
                {s.byArchitecture.map((r) => (
                  <li
                    key={r.architecture.id}
                    className="grid grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-4 px-3 py-2.5"
                  >
                    <ArchName
                      id={r.architecture.id}
                      name={r.architecture.name}
                      projectName={r.architecture.projectName}
                    />
                    {r.lastScanAt && !(r.findings.total ?? 0) ? (
                      <span className="text-diff-added-fg text-xs">No open findings</span>
                    ) : r.lastScanAt ? (
                      <SeverityBar
                        counts={r.findings}
                        onSelect={(sev) => openArc(r.architecture.id, sev)}
                      />
                    ) : (
                      <span className="text-ink-4 text-xs">Not scanned</span>
                    )}
                    <span className="text-2xs text-ink-3 w-28 text-right">
                      {r.scanningRunId && (
                        <div>
                          <Link
                            to="/architectures/$architectureId/evidence"
                            params={{ architectureId: r.architecture.id }}
                            className="text-ink-2 hover:text-ink mb-0.5 inline-flex items-center gap-1 rounded-full border px-1.5 py-px hover:underline"
                            data-testid="scanning-chip"
                          >
                            <Loader2 className="size-3 animate-spin" aria-hidden />
                            Scanning…
                          </Link>
                        </div>
                      )}
                      {r.lastScanAt ? (
                        <>
                          scanned <RelativeTime value={r.lastScanAt} />
                        </>
                      ) : null}
                      {r.waived > 0 && <div>{r.waived} waived</div>}
                    </span>
                  </li>
                ))}
              </ul>
            </PageSection>

            {s.topRules.length > 0 && (
              <PageSection title="Most common rules">
                <div className="bg-surface overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rule</TableHead>
                        <TableHead>Severity</TableHead>
                        <TableHead className="text-right">Findings</TableHead>
                        <TableHead className="text-right">Architectures</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {s.topRules.map((r) => (
                        <TableRow key={`${r.tool}:${r.ruleId}`}>
                          <TableCell className="max-w-96">
                            <div className="truncate">{r.title}</div>
                            <div className="text-2xs text-ink-3 font-mono">
                              {r.ruleId} · {r.tool}
                            </div>
                          </TableCell>
                          <TableCell>
                            <StatusBadge kind="severity" value={r.severity} />
                          </TableCell>
                          <TableCell className="tabular text-right">{r.count}</TableCell>
                          <TableCell className="tabular text-right">{r.architectures}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </PageSection>
            )}
          </>
        )}

        {s.expiringWaivers.length > 0 && (
          <PageSection title="Waivers expiring soon">
            <ul className="bg-surface divide-y rounded-lg border">
              {s.expiringWaivers.map((w, i) => (
                <li key={w.findingId ?? i} className="flex items-center gap-3 px-3 py-2 text-sm">
                  {w.severity && <StatusBadge kind="severity" value={w.severity} />}
                  <span className="min-w-0 flex-1">
                    <Link
                      to="/architectures/$architectureId/evidence"
                      params={{ architectureId: w.architectureId }}
                      search={w.findingId ? { finding: w.findingId } : {}}
                      className="block truncate hover:underline"
                    >
                      {w.title ?? w.ruleId ?? 'Finding'}
                    </Link>
                    <span className="text-2xs text-ink-3 block truncate">
                      {w.architectureName} · {w.reason}
                    </span>
                  </span>
                  <span className="text-2xs text-ink-3 shrink-0">
                    expires <RelativeTime value={w.expiresAt} />
                  </span>
                </li>
              ))}
            </ul>
          </PageSection>
        )}
      </div>
    </Page>
  )
}

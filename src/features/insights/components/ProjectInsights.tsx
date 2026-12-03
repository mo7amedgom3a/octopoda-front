import { useQuery } from '@tanstack/react-query'

import { SeverityBar, StatRow, StatTile } from '@/components/charts'
import { CostValue, RelativeTime } from '@/components/data'
import { useSession } from '@/stores/session.store'

import { orgArchitecturesQuery } from '../api/queries'
import { urgentCount } from '../lib/present'
import { SeverityChips } from './bits'

function useProjectSummaries(projectId: string) {
  const org = useSession((s) => s.org?.slug ?? '')
  return useQuery({ ...orgArchitecturesQuery(org, { projectId }), enabled: Boolean(org) })
}

/** Project tiles: total cost, findings, latest change. Archived architectures are left out. */
export function ProjectSummary({ projectId }: { projectId: string }) {
  const list = useProjectSummaries(projectId)
  if (!list.data?.length) return null
  const rows = list.data
  const currency = rows[0]?.currency ?? 'USD'
  const total = rows.reduce((sum, r) => sum + (r.monthlyCents ?? 0), 0)
  const priced = rows.filter((r) => r.monthlyCents != null).length
  const findings = rows.reduce(
    (acc, r) => {
      for (const k of ['critical', 'high', 'medium', 'low', 'info'] as const) {
        acc[k] = (acc[k] ?? 0) + (r.findings[k] ?? 0)
      }
      return acc
    },
    {} as Record<string, number>,
  )
  const latest = rows
    .map((r) => r.latestVersion)
    .filter((v) => v != null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const open = rows.reduce((sum, r) => sum + r.openProposals, 0)
  return (
    <div className="space-y-3">
      <StatRow>
        <StatTile
          label="Monthly estimate"
          value={<CostValue cents={total} currency={currency} short />}
          hint={`${priced} of ${rows.length} architectures priced`}
        />
        <StatTile label="Critical + high" value={urgentCount(findings)} />
        <StatTile label="Open proposals" value={open} />
        <StatTile
          label="Last change"
          value={latest ? <RelativeTime value={latest.createdAt} /> : '—'}
          hint={
            latest
              ? `v${latest.seq} · ${latest.createdBy.name ?? latest.createdBy.type}`
              : undefined
          }
        />
      </StatRow>
      {Object.values(findings).some(Boolean) && <SeverityBar counts={findings} />}
    </div>
  )
}

/** Inside a project row: latest version, cost and severity chips. */
export function ArchitectureRowStats({
  projectId,
  architectureId,
}: {
  projectId: string
  architectureId: string
}) {
  // One request for the whole project; every row reads the same cached list.
  const list = useProjectSummaries(projectId)
  const a = list.data?.find((r) => r.id === architectureId)
  if (!a) return null
  return (
    <span className="hidden items-center gap-3 md:flex">
      <SeverityChips findings={a.findings} scanned={Boolean(a.lastScanAt)} />
      {a.latestVersion && (
        <span className="tabular text-ink-3 text-xs">v{a.latestVersion.seq}</span>
      )}
      <span className="w-24 text-right text-sm">
        {a.monthlyCents != null ? (
          <CostValue cents={a.monthlyCents} currency={a.currency} />
        ) : (
          <span className="text-2xs text-ink-4">no estimate</span>
        )}
      </span>
    </span>
  )
}

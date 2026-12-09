import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Loader2, ShieldCheck, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'

import { SEVERITY, type SeverityLevel } from '@/components/status/styles'
import { useLiveChanges } from '@/services/realtime.service'

import { useScanPolicy } from '../api/hooks'
import { quickChecksQuery } from '../api/queries'

const QUIET_SECONDS_DEFAULT = 60

/**
 * Instant security rules over the live graph. They re-run on every change, so adding a public
 * bucket or an open SSH port shows up here at once; the full sandbox scan (checkov, trivy, tflint)
 * follows once edits go quiet, and its findings appear below.
 */
export function QuickChecks({
  architectureId,
  projectId,
  scanning = false,
  limit = 8,
}: {
  architectureId: string
  projectId?: string
  scanning?: boolean
  limit?: number
}) {
  const checks = useQuery(quickChecksQuery(architectureId))
  const [expanded, setExpanded] = useState(false)
  const rows = checks.data?.checks ?? []
  const shown = expanded ? rows : rows.slice(0, limit)

  return (
    <section className="bg-surface flex flex-col gap-3 rounded-lg border p-4" data-testid="quick-checks">
      <header className="flex flex-wrap items-center gap-2">
        <Zap className="text-diff-changed size-4" aria-hidden />
        <h3 className="text-sm font-medium">Quick checks</h3>
        <span className="text-2xs text-ink-4">
          live · revision {checks.data?.revision ?? '…'}
          {checks.isFetching && !checks.isPending ? ' · re-checking…' : ''}
        </span>
        <div className="ml-auto">
          <ScanStatusChip architectureId={architectureId} projectId={projectId} scanning={scanning} />
        </div>
      </header>
      {checks.isPending ? (
        <p className="text-ink-3 text-xs">Checking the live architecture…</p>
      ) : checks.isError ? (
        <p className="text-ink-3 text-xs">Quick checks are unavailable right now.</p>
      ) : rows.length === 0 ? (
        <p className="text-ink-3 flex items-center gap-1.5 text-xs" data-testid="quick-checks-clean">
          <ShieldCheck className="text-diff-added size-3.5" aria-hidden />
          No issues the quick rules know about. The full scan checks much more.
        </p>
      ) : (
        <>
          <ul className="divide-border divide-y text-xs">
            {shown.map((item) => {
              const style = SEVERITY[item.severity as SeverityLevel] ?? SEVERITY.info
              const Icon = style.icon
              return (
                <li
                  key={`${item.componentId}-${item.ruleId}`}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5"
                  data-rule={item.ruleId}
                >
                  <span
                    className={`inline-flex w-[76px] shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${style.chip}`}
                  >
                    <Icon className="size-3" aria-hidden />
                    {style.label}
                  </span>
                  <span className="text-ink-2">{item.title}</span>
                  <Link
                    to="/architectures/$architectureId/components/$componentId"
                    params={{ architectureId, componentId: item.componentId }}
                    className="text-ink-3 hover:text-ink font-mono underline-offset-2 hover:underline"
                  >
                    {item.handle}
                  </Link>
                  <span className="text-ink-4 ml-auto font-mono">{item.ruleId}</span>
                  <span className="text-ink-4 basis-full pl-[84px]">Fix: {item.remediation}</span>
                </li>
              )
            })}
          </ul>
          {rows.length > limit && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="text-ink-3 hover:text-ink self-start text-xs underline-offset-2 hover:underline"
            >
              {expanded ? 'Show fewer' : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}

/**
 * Where the full scan stands after the latest change: queued (auto-scan waits for edits to go
 * quiet), running, or done. Only what the client saw: a change made before the page opened shows
 * no countdown.
 */
export function ScanStatusChip({
  architectureId,
  projectId,
  scanning,
}: {
  architectureId: string
  projectId?: string
  scanning: boolean
}) {
  const policy = useScanPolicy(projectId)
  const lastPatch = useLiveChanges((state) => state.lastPatch[architectureId])
  const lastScan = useLiveChanges((state) => state.lastScan[architectureId])
  const [now, setNow] = useState(() => Date.now())
  const autoScan = policy.data?.autoScan ?? true
  const quiet = policy.data?.quietSeconds ?? QUIET_SECONDS_DEFAULT
  const pending = Boolean(lastPatch && (!lastScan || lastScan < lastPatch.at))

  useEffect(() => {
    if (!pending || scanning) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [pending, scanning])

  if (scanning) {
    return (
      <span className="text-2xs text-ink-3 inline-flex items-center gap-1" data-testid="scan-status">
        <Loader2 className="size-3 animate-spin" aria-hidden />
        Full scan running…
      </span>
    )
  }
  if (!pending || !lastPatch) return null
  if (!autoScan) {
    return (
      <span className="text-2xs text-ink-4" data-testid="scan-status">
        Changed since the last scan · auto-scan is off
      </span>
    )
  }
  const remaining = Math.max(0, Math.ceil(quiet - (now - lastPatch.at) / 1000))
  return (
    <span className="text-2xs text-ink-3" data-testid="scan-status">
      {remaining > 0
        ? `Full scan queued · starts in ~${remaining}s if no more edits`
        : 'Full scan starting…'}
    </span>
  )
}

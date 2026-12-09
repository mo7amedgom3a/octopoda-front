import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FileUp, GitPullRequestArrow, Play } from 'lucide-react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton, errorMessage } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { usePermission } from '@/shared/auth/permissions'
import { architectureQuery } from '@/features/architecture-canvas'

import { useEstimate, useFindings, useRun, useVersions } from '../api/hooks'
import { useStartScan } from '../api/mutations'
import { isSeverity, type SeverityValue } from '../api/queries'
import { isRunTerminal } from '../lib/presentation'
import { useEvidenceLive } from '../hooks/useEvidenceLive'
import { CostSummaryLine } from './CostSummaryLine'
import { FindingsPanel } from './Findings'
import { FindingSheet } from './FindingSheet'
import { QuickChecks } from './QuickChecks'
import { ScanPanel, ScanPolicyRow } from './ScanPanel'

/** The evidence page's URL state (`?version=&severity=&finding=&run=`). */
export interface EvidenceSearch {
  version?: string
  severity?: SeverityValue
  finding?: string
  run?: string
}

/**
 * FE-08: findings and scans for one version (cost has its own page, linked here). The state lives in the URL so a link keeps the
 * version, the severity filter, the open finding and the scan being followed.
 */
export function EvidenceScreen({
  architectureId,
  search,
  onSearch,
}: {
  architectureId: string
  search: EvidenceSearch
  onSearch: (next: Partial<EvidenceSearch>) => void
}) {
  const arc = useQuery(architectureQuery(architectureId))
  const versions = useVersions(architectureId)
  const severity = isSeverity(search.severity) ? search.severity : undefined
  const selected =
    versions.data?.find((version) => version.id === search.version) ?? versions.data?.[0]
  const versionId = selected?.id
  const findings = useFindings(architectureId, versionId, severity)
  const estimate = useEstimate(architectureId, versionId)
  // The scan to follow: the one just started (`?run=`), or the run behind the findings.
  const shownRunId = search.run ?? findings.data?.pages[0]?.data.find((item) => item.runId)?.runId
  const run = useRun(shownRunId)
  const scan = useStartScan(architectureId, versionId)
  const archived = Boolean(arc.data?.archivedAt)
  const canScan = usePermission('scan') && !archived
  const scanning = Boolean(run.data && !isRunTerminal(run.data.status))
  useEvidenceLive(architectureId, shownRunId)

  function startScan() {
    scan.mutate(undefined, {
      onSuccess: (created) => {
        toast('Scan started', { description: 'Steps appear here as the sandbox runs them.' })
        onSearch({ run: created.id, finding: undefined })
      },
      onError: (error) => toast.error(errorMessage(error)),
    })
  }

  function changeVersion(id: string) {
    onSearch({ version: id, run: undefined, finding: undefined })
  }

  const runStatus = run.data?.status
  const scanFailed = Boolean(runStatus && isRunTerminal(runStatus) && runStatus !== 'passed')
  const scanned =
    estimate.data != null ||
    (findings.data?.pages[0]?.summary.total ?? 0) > 0 ||
    runStatus === 'passed'

  return (
    <Page
      title="Security"
      description="Quick checks follow every change live; the full scan checks each version once edits settle."
      actions={
        canScan && versionId ? (
          scanning ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button disabled>
                    <Play className="size-4" />
                    Scanning…
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>The scan is running; follow its steps below.</TooltipContent>
            </Tooltip>
          ) : (
            <Button onClick={startScan} disabled={scan.isPending}>
              <Play className="size-4" />
              {scan.isPending ? 'Starting…' : 'Run scan'}
            </Button>
          )
        ) : undefined
      }
      toolbar={
        versions.data && versions.data.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={versionId} onValueChange={changeVersion}>
              <SelectTrigger size="sm" aria-label="Version" className="max-w-[280px]">
                <SelectValue placeholder="Version" />
              </SelectTrigger>
              <SelectContent>
                {versions.data.map((version) => (
                  <SelectItem key={version.id} value={version.id}>
                    v{version.seq}
                    {version.message ? ` · ${version.message.slice(0, 60)}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected && (
              <span className="text-2xs text-ink-3">
                created <RelativeTime value={selected.createdAt} />
                {selected.status !== 'ready' && <> · {selected.status}</>}
              </span>
            )}
            {scan.error != null && (
              <span role="alert" className="text-diff-removed-fg text-xs">
                {errorMessage(scan.error)}
              </span>
            )}
          </div>
        ) : undefined
      }
    >
      <QuickChecks
        architectureId={architectureId}
        projectId={arc.data?.projectId}
        scanning={scanning}
      />
      <div className="h-6" aria-hidden />
      {versions.isError ? (
        <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
      ) : versions.isPending ? (
        <ListSkeleton rows={6} />
      ) : versions.data.length === 0 ? (
        <EmptyState
          icon={GitPullRequestArrow}
          title="No versions yet"
          description="A scan checks a version. Accept a change or import a Terraform plan to create the first one."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/architectures/$architectureId/proposals" params={{ architectureId }}>
                  Proposals
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link to="/architectures/$architectureId/imports" params={{ architectureId }}>
                  <FileUp className="size-3.5" />
                  Import a plan
                </Link>
              </Button>
            </div>
          }
          className="rounded-lg border border-dashed py-16"
        />
      ) : (
        <div className="space-y-6">
          {run.data && (
            <ScanPanel
              run={run.data}
              onRefresh={() => void run.refetch()}
              refreshing={run.isFetching}
            />
          )}

          <PageSection title="Findings">
            <FindingsPanel
              arcId={architectureId}
              severity={severity}
              onSeverity={(next) => onSearch({ severity: next })}
              query={findings}
              onOpen={(findingId) => onSearch({ finding: findingId })}
              scanned={scanned}
              scanFailed={scanFailed}
            />
          </PageSection>

          <PageSection
            title="Cost"
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link
                  to="/architectures/$architectureId/cost"
                  params={{ architectureId }}
                  search={{ version: versionId }}
                >
                  Open cost
                </Link>
              </Button>
            }
          >
            <CostSummaryLine estimate={estimate.data} error={estimate.error} />
          </PageSection>

          <ScanPolicyRow projectId={arc.data?.projectId} />
        </div>
      )}

      <FindingSheet
        arcId={architectureId}
        findingId={search.finding}
        archived={archived}
        onClose={() => onSearch({ finding: undefined })}
      />
    </Page>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { FileJson, TriangleAlert, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { CodeBlock } from '@/components/data'
import { ErrorState, errorMessage, fixHint, JobProgress, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { architectureQuery } from '@/features/architecture-canvas'
import { proposalQuery } from '@/features/proposals'
import type { ImportJobOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { useStartImport } from '../api/mutations'
import { importJobQuery, importLogsQuery } from '../api/queries'
import { importSteps, RUNNING } from '../lib/steps'
import { CoverageSummary } from './CoverageSummary'

/**
 * Terraform import (README §2): drop `plan.json` → one progress line → Review proposal.
 * The job lives in the URL (`?job=imp_…`), so a reload or a shared link shows the same report.
 */
export function ImportsScreen({
  arcId,
  jobId,
  onJob,
}: {
  arcId: string
  jobId?: string
  onJob: (jobId: string | undefined) => void
}) {
  return (
    <Page
      title="Import from Terraform"
      description="Bring an existing stack in from a plan. Secrets are removed first, and nothing changes until you accept the proposal."
    >
      {jobId ? (
        <JobView key={jobId} arcId={arcId} jobId={jobId} onAgain={() => onJob(undefined)} />
      ) : (
        <UploadZone arcId={arcId} onStarted={onJob} />
      )}
    </Page>
  )
}

// --- upload --------------------------------------------------------------------------------------

function UploadZone({ arcId, onStarted }: { arcId: string; onStarted: (id: string) => void }) {
  const arc = useQuery(architectureQuery(arcId))
  const canImport = usePermission('import')
  const start = useStartImport(arc.data?.projectId ?? '', arcId)
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const archived = Boolean(arc.data?.archivedAt)
  const disabled = !canImport || archived || !arc.data || start.isPending

  const send = (file: File | undefined) => {
    if (!file || disabled) return
    setRefused(null)
    if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
      setRefused(`${file.name} isn’t JSON. Upload the output of terraform show -json.`)
      return
    }
    start.mutate(file, { onSuccess: (job) => onStarted(job.id) })
  }

  const error = refused ?? (start.error ? errorMessage(start.error) : null)
  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          send(e.dataTransfer.files[0])
        }}
        className={cn(
          'flex flex-col items-center gap-3 rounded-lg border-[1.5px] border-dashed px-6 py-12 text-center transition-colors',
          over ? 'border-(--drop-ok) bg-(--drop-ok)/5' : 'border-border-strong',
          disabled && 'opacity-60',
        )}
        data-testid="import-dropzone"
      >
        <FileJson className="text-ink-3 size-8" aria-hidden />
        <div className="space-y-1">
          <p className="font-medium">{start.isPending ? 'Uploading…' : 'Drop plan.json here'}</p>
          <p className="text-ink-3 text-sm">
            {!canImport
              ? 'Importing needs the engineer role.'
              : archived
                ? 'This architecture is archived.'
                : 'Or choose the file. It goes to this architecture as a proposal.'}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => input.current?.click()}
          disabled={disabled}
        >
          <Upload /> Choose file
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Terraform plan (JSON)"
          tabIndex={-1}
          onChange={(e) => {
            send(e.target.files?.[0])
            e.target.value = '' // choosing the same file again still fires
          }}
        />
      </div>
      {error && (
        <div
          role="alert"
          className="border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg flex items-start gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p>{error}</p>
            {start.error && fixHint(start.error) && (
              <p className="text-xs opacity-80">{fixHint(start.error)}</p>
            )}
          </div>
        </div>
      )}
      <PageSection title="Make a plan file">
        <p className="text-ink-2 mb-2 text-sm">In your Terraform directory:</p>
        <CodeBlock
          code={'terraform plan -out=plan.out\nterraform show -json plan.out > plan.json'}
        />
      </PageSection>
    </div>
  )
}

// --- one job -------------------------------------------------------------------------------------

const LABEL: Record<string, string> = {
  queued: 'Waiting to start',
  running: 'Importing',
  succeeded: 'Import finished',
  failed: 'Import failed',
  quarantined: 'Import stopped',
  cancelled: 'Import cancelled',
}

function JobView({ arcId, jobId, onAgain }: { arcId: string; jobId: string; onAgain: () => void }) {
  const job = useQuery(importJobQuery(jobId))
  const log = useQuery(importLogsQuery(jobId))
  if (job.isLoading) return <ListSkeleton rows={2} />
  if (job.error || !job.data)
    return <ErrorState error={job.error} onRetry={() => void job.refetch()} />
  const j = job.data
  const entries = log.data ?? []
  return (
    <div className="space-y-6" data-testid="import-job">
      <JobProgress
        label={LABEL[j.status] ?? j.status}
        status={
          j.status === 'quarantined' ? 'failed' : j.status === 'queued' ? 'pending' : j.status
        }
        steps={importSteps(j, entries)}
        log={entries.map(
          (e) =>
            `${new Date(e.at).toLocaleTimeString()}  ${String(e.payload.step ?? e.type)}  ${String(e.payload.percent ?? '')}%`,
        )}
      />
      {j.status === 'succeeded' && <Report arcId={arcId} job={j} />}
      {(j.status === 'failed' || j.status === 'quarantined' || j.status === 'cancelled') && (
        <Failure job={j} />
      )}
      {!RUNNING.has(j.status) && (
        <Button variant="ghost" size="sm" onClick={onAgain}>
          <Upload /> Import another plan
        </Button>
      )}
    </div>
  )
}

function Failure({ job }: { job: ImportJobOut }) {
  const message = typeof job.error?.message === 'string' ? job.error.message : null
  return (
    <div
      role="alert"
      className="border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg space-y-1 rounded-md border px-3 py-2 text-sm"
    >
      <p className="font-medium">
        {job.status === 'quarantined'
          ? 'A secret survived redaction, so the import stopped and the plan was discarded.'
          : 'The plan couldn’t be imported.'}
      </p>
      {job.status === 'quarantined' ? (
        <p className="text-xs">Remove the credential from the plan and import it again.</p>
      ) : (
        message && <p className="font-mono text-xs">{message}</p>
      )}
    </div>
  )
}

function Report({ arcId, job }: { arcId: string; job: ImportJobOut }) {
  const navigate = useNavigate()
  const proposal = useQuery({
    ...proposalQuery(job.proposalId ?? ''),
    enabled: Boolean(job.proposalId),
  })
  const { supported, generic, total } = job.coverage
  const status = proposal.data?.status
  return (
    <div className="space-y-6">
      <CoverageSummary
        supported={supported}
        generic={generic}
        total={total}
        redactionCount={job.redactionCount}
        action={
          job.proposalId ? (
            status && status !== 'open' ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/architectures/$architectureId" params={{ architectureId: arcId }}>
                  Proposal {status} · open canvas
                </Link>
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() =>
                  void navigate({
                    to: '/architectures/$architectureId',
                    params: { architectureId: arcId },
                    search: { proposal: job.proposalId! },
                  })
                }
              >
                Review proposal
              </Button>
            )
          ) : null
        }
      >
        {!job.proposalId && (
          <p className="text-ink-2 text-sm">
            Nothing to change: the architecture already matches this plan.
          </p>
        )}
      </CoverageSummary>

      {job.unmapped.length > 0 && (
        <PageSection title={`Kept as generic (${job.unmapped.length})`}>
          <p className="text-ink-3 mb-3 text-sm">
            The catalog has no entry for these Terraform types yet. They come in as generic
            components, so nothing is lost; their settings are kept but not checked.
          </p>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resource</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Where</TableHead>
                  <TableHead>Why</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {job.unmapped.map((u) => (
                  <TableRow key={u.address}>
                    <TableCell className="font-mono text-xs">{u.address}</TableCell>
                    <TableCell className="font-mono text-xs">{u.type}</TableCell>
                    <TableCell className="text-ink-3 font-mono text-xs">
                      {u.file ? `${u.file}${u.line ? `:${u.line}` : ''}` : '—'}
                    </TableCell>
                    <TableCell className="text-ink-2 text-xs">
                      {u.reason ?? 'No catalog kind'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </PageSection>
      )}
    </div>
  )
}

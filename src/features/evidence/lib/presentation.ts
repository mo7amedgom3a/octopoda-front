/** Small pure helpers for the evidence page (labels, jobs, money); unit-tested. */
import type { JobStep } from '@/components/feedback'
import { formatCents } from '@/components/data'
import type { FindingOut, RunOut, RunStepOut } from '@/shared/api/sdk'
import { isApiError } from '@/shared/api/errors'

export const SEVERITY_LABEL: Record<string, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Info',
}

export function severityLabel(severity: string): string {
  return SEVERITY_LABEL[severity] ?? severity
}

/** `passed | failed | error | cancelled` are the terminal run states; `queued | running` are not. */
export function isRunTerminal(status: string): boolean {
  return ['passed', 'failed', 'error', 'cancelled'].includes(status)
}

export function runLabel(status: string): string {
  switch (status) {
    case 'queued':
      return 'Queued'
    case 'running':
      return 'Scanning'
    case 'passed':
      return 'Scan passed'
    case 'failed':
      return 'Scan failed'
    case 'error':
      return 'Scan errored'
    case 'cancelled':
      return 'Scan cancelled'
    default:
      return status
  }
}

/** `1.2 MB`, `840 B`: artifact sizes are detail, not a number anyone acts on. */
export function sizeLabel(bytes: number | null | undefined): string {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function money(cents: number | null | undefined, currency = 'USD'): string {
  if (cents == null) return '—'
  return formatCents(cents, currency)
}

export function durationLabel(startedAt: string | null, finishedAt: string | null): string | null {
  if (!startedAt || !finishedAt) return null
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime()
  if (!Number.isFinite(ms) || ms < 0) return null
  return ms < 1000 ? '<1s' : `${Math.round(ms / 1000)}s`
}

/** Tool steps as `JobProgress` wants them: name, status, the one useful line of output. */
export function toJobSteps(steps: readonly RunStepOut[]): JobStep[] {
  return steps.map((step) => ({
    name: step.name,
    status: step.status,
    detail: step.message ?? null,
  }))
}

/**
 * The one-line answer for a run. Only a passed run may quote a findings count: a failed scan did
 * not run the scanners, and quoting "0 findings" would read as a clean bill. A failed run that
 * still reached the cost step says so ("cost only").
 */
export function runSummaryLine(run: RunOut): string {
  const parts = [runLabel(run.status)]
  if (run.status === 'passed') parts.push(`${run.summary.total} findings`)
  if (run.estimateTotalCents != null) {
    parts.push(
      run.status === 'passed'
        ? `${money(run.estimateTotalCents)}/mo`
        : `cost only · ${money(run.estimateTotalCents)}/mo`,
    )
  }
  return parts.join(' · ')
}

/** The step that failed, with the tool's own message ("tool not found: terraform"). */
export function failingStep(steps: readonly RunStepOut[]): RunStepOut | undefined {
  return steps.find((step) => step.status === 'failed' && step.message)
}

/** Where the scanner pointed: file and line, or "architecture" for whole-graph rules. */
export function findingLocation(finding: Pick<FindingOut, 'file' | 'line'>): string | null {
  if (!finding.file) return null
  return finding.line ? `${finding.file}:${finding.line}` : finding.file
}

/** A finding is open, waived or fixed; `orphanedAt` is an overlay ("its component is gone"). */
export function findingStatus(finding: Pick<FindingOut, 'status' | 'orphanedAt'>): {
  label: string
  tone: 'open' | 'waived' | 'fixed' | 'orphaned'
} {
  if (finding.orphanedAt) return { label: 'Orphaned', tone: 'orphaned' }
  if (finding.status === 'waived') return { label: 'Waived', tone: 'waived' }
  if (finding.status === 'fixed') return { label: 'Fixed', tone: 'fixed' }
  return { label: 'Open', tone: 'open' }
}

/** "3 rules · checkov": the table's rule cell secondary line. */
export function findingToolLine(finding: Pick<FindingOut, 'tool' | 'frameworks'>): string {
  const frameworks = finding.frameworks.filter(Boolean)
  return frameworks.length ? `${finding.tool} · ${frameworks.join(', ')}` : finding.tool
}


/** `OCTO_COST_UNSUPPORTED_REGION` is an answer ("we have no prices"), not a page failure. */
export function isUnpricedRegion(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.code === 'OCTO_COST_UNSUPPORTED_REGION' || /no prices for/i.test(error.message))
  )
}

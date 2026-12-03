import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, Check, GitPullRequestArrow } from 'lucide-react'

import { CostDelta } from '@/components/data'
import { DiffChip, ProvenanceTag } from '@/components/status'
import { diffCounts, proposalQuery, STATUS_LABEL } from '@/features/proposals'
import type { AgentCostDelta } from '../schemas/events'
import { Button } from '@/shared/ui/button'

/**
 * The decision at the end of a run: what the agent prepared, its size and cost delta, and the way
 * into the ghost diff (FE-06). The proposal is fetched so the card stays truthful after a reload
 * and after the person accepts or rejects it elsewhere. `report` is the run's final report: the
 * sandbox verification and the reviewer's reasons.
 */
export function AgentProposalCard({
  arcId,
  proposalId,
  title,
  costDelta,
  report,
}: {
  arcId: string
  proposalId: string
  title?: string | null
  costDelta?: AgentCostDelta | null
  report?: Record<string, unknown> | null
}) {
  const navigate = useNavigate()
  const query = useQuery(proposalQuery(proposalId))
  const proposal = query.data
  const cents = proposal?.impact.costDeltaCents ?? costDelta?.deltaCents ?? null
  const counts = proposal ? diffCounts(proposal) : null
  const status = proposal?.status ?? 'open'
  const open = status === 'open'
  const verify = verifyOf(report)
  const reasons = reviewReasons(report)

  return (
    <div data-testid="agent-proposal" className="bg-surface mt-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <ProvenanceTag source="agent" detail={proposal?.client ?? undefined} />
        <span className="text-2xs text-ink-3 ml-auto">{STATUS_LABEL[status]}</span>
      </div>
      <p className="mt-2 text-sm font-medium">
        {proposal?.title ?? title ?? 'Prepared a proposal'}
      </p>
      {(counts || cents != null) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {counts && <DiffChip {...counts} />}
          {cents != null && <CostDelta cents={cents} />}
        </div>
      )}

      {verify && (
        <div
          data-testid="agent-verify"
          className={
            verify.ok
              ? 'text-ink-3 mt-2 flex items-start gap-1.5 text-xs'
              : 'border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg mt-2 rounded-md border px-2 py-1.5 text-xs'
          }
        >
          {verify.ok ? (
            <Check className="text-ink-3 mt-0.5 size-3 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
          )}
          <span className="min-w-0">
            {verify.ok
              ? verify.skipped
                ? 'Sandbox check: format clean, validate skipped'
                : 'Sandbox check passed'
              : 'Sandbox check failed'}
            {!verify.ok && verify.diagnostics.length > 0 && (
              <span className="mt-0.5 block whitespace-pre-wrap">
                {verify.diagnostics.slice(0, 3).join('\n')}
              </span>
            )}
          </span>
        </div>
      )}

      {reasons.length > 0 && (
        <ul className="text-2xs text-ink-3 mt-1.5 space-y-0.5">
          {reasons.slice(0, 3).map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      {open && (
        <Button
          variant="outline"
          size="xs"
          className="mt-3"
          onClick={() =>
            void navigate({
              to: '/architectures/$architectureId',
              params: { architectureId: arcId },
              search: { proposal: proposalId },
            })
          }
        >
          <GitPullRequestArrow className="size-3" />
          Review proposal
        </Button>
      )}
    </div>
  )
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function verifyOf(report?: Record<string, unknown> | null) {
  const verify = asRecord(report?.verify)
  if (!verify) return null
  const steps = Array.isArray(verify.steps) ? verify.steps : []
  return {
    ok: verify.ok === true,
    skipped: steps.some((step) => asRecord(step)?.skipped === true),
    diagnostics: Array.isArray(verify.diagnostics)
      ? verify.diagnostics.filter((item): item is string => typeof item === 'string')
      : [],
  }
}

function reviewReasons(report?: Record<string, unknown> | null): string[] {
  const review = asRecord(report?.review)
  const reasons = review?.reasons
  return Array.isArray(reasons)
    ? reasons.filter((item): item is string => typeof item === 'string')
    : []
}

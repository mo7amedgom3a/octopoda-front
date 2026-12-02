import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { GitPullRequestArrow } from 'lucide-react'

import { CostDelta } from '@/components/data'
import { DiffChip, ProvenanceTag } from '@/components/status'
import { diffCounts, proposalQuery, STATUS_LABEL } from '@/features/proposals'
import type { AgentCostDelta } from '../schemas/events'
import { Button } from '@/shared/ui/button'

/**
 * The decision at the end of a run: what the agent prepared, its size and cost delta, and the way
 * into the ghost diff (FE-06). The proposal is fetched so the card stays truthful after a reload
 * and after the person accepts or rejects it elsewhere.
 */
export function AgentProposalCard({
  arcId,
  proposalId,
  title,
  costDelta,
}: {
  arcId: string
  proposalId: string
  title?: string | null
  costDelta?: AgentCostDelta | null
}) {
  const navigate = useNavigate()
  const query = useQuery(proposalQuery(proposalId))
  const proposal = query.data
  const cents = proposal?.impact.costDeltaCents ?? costDelta?.deltaCents ?? null
  const counts = proposal ? diffCounts(proposal) : null
  const status = proposal?.status ?? 'open'
  const open = status === 'open'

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

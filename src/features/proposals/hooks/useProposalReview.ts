import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { PublicOp } from '@/stores/graph'
import { useGraphStore } from '@/stores/graph'

import { changeSetQuery, proposalQuery } from '../api/queries'
import { ghostDiff, type GhostResult } from '../lib/ghost'

/**
 * Everything a review needs: the proposal, its change set (the ops) and the ghost diff against the
 * committed graph. `stale`: the graph moved since it was proposed, so the server will refuse it.
 */
export function useProposalReview(proposalId: string) {
  const proposal = useQuery(proposalQuery(proposalId))
  const changeSet = useQuery({
    ...changeSetQuery(proposal.data?.changeSetId ?? ''),
    enabled: Boolean(proposal.data),
  })
  const committed = useGraphStore((s) => s.committed)
  const open = proposal.data?.status === 'open'
  const ghost = useMemo<GhostResult | null>(
    () =>
      open && committed && changeSet.data
        ? ghostDiff(committed, changeSet.data.ops as PublicOp[])
        : null,
    [open, committed, changeSet.data],
  )
  const head = committed?.revision ?? null
  const stale = Boolean(
    open && changeSet.data && head !== null && changeSet.data.baseRevision !== head,
  )
  return {
    proposal,
    changeSet,
    ghost,
    stale,
    head,
    isLoading: proposal.isLoading || (Boolean(proposal.data) && changeSet.isLoading),
    error: proposal.error ?? changeSet.error,
  }
}

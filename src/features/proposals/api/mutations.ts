import { useMutation, useQueryClient } from '@tanstack/react-query'

import { rememberOwnChangeSet } from '@/services/own-changes'
import { useIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import {
  acceptProposalV1ProposalsProposalAcceptPost,
  openProposalPullRequestV1ArchitecturesArchitectureProposalsProposalPullRequestPost,
  type ProposalOut,
  rejectProposalV1ProposalsProposalRejectPost,
  unwrap,
} from '@/shared/api/sdk'

function useRefresh(proposal: ProposalOut) {
  const qc = useQueryClient()
  return (next: ProposalOut) => {
    qc.setQueryData(keys.proposal(next.id), next)
    return qc.invalidateQueries({ queryKey: ['proposals', proposal.architectureId] })
  }
}

/** Apply the proposal's change set. A stale base answers 409 `OCTO_WH_409_STALE_REVISION`. */
export function useAcceptProposal(proposal: ProposalOut) {
  const intent = useIntentKey()
  const refresh = useRefresh(proposal)
  return useMutation({
    mutationFn: () => {
      // The graph.patched echo is ours: the caller shows its own toast.
      rememberOwnChangeSet(proposal.changeSetId)
      return unwrap(
        acceptProposalV1ProposalsProposalAcceptPost({
          path: { proposal: proposal.id },
          headers: intent.headers(),
          throwOnError: true,
        }),
      )
    },
    onSuccess: (out) => {
      intent.reset()
      rememberOwnChangeSet(out.changeSet.id)
      return refresh({ ...out.proposal, status: 'accepted' })
    },
  })
}

export function useRejectProposal(proposal: ProposalOut) {
  const intent = useIntentKey()
  const refresh = useRefresh(proposal)
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap(
        rejectProposalV1ProposalsProposalRejectPost({
          path: { proposal: proposal.id },
          body: { reason },
          headers: intent.headers(),
          throwOnError: true,
        }),
      ),
    onSuccess: (out) => {
      intent.reset()
      return refresh(out)
    },
  })
}


/**
 * Commit the proposal's Terraform on a branch of the bound repository and open a pull request.
 * Idempotent per proposal: a second click returns the same PR. A mock binding answers 503.
 */
export function useOpenProposalPr(proposal: ProposalOut) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        openProposalPullRequestV1ArchitecturesArchitectureProposalsProposalPullRequestPost({
          path: { architecture: proposal.architectureId, proposal: proposal.id },
          body: { title: proposal.title, rationale: proposal.rationale ?? undefined },
          throwOnError: true,
        }),
      ),
    onSuccess: (pull) => {
      void qc.invalidateQueries({ queryKey: ['git-pull-requests'] })
      return pull
    },
  })
}

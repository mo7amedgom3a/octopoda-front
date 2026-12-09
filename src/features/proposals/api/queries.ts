import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getChangeSetV1ChangeSetsChangeSetGet,
  getProposalV1ProposalsProposalGet,
  listProposalsV1ArchitecturesArchitectureProposalsGet,
  proposalImpactV1ProposalsProposalImpactGet,
  unwrap,
} from '@/shared/api/sdk'

/** Newest first. One page of 100 is plenty for an inbox; older ones live in History. */
export const proposalsQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.proposals(arcId),
    queryFn: () =>
      unwrap(
        listProposalsV1ArchitecturesArchitectureProposalsGet({
          path: { architecture: arcId },
          query: { limit: 100 },
          throwOnError: true,
        }),
      ),
    select: (page) => page.data,
  })

export const proposalQuery = (proposalId: string) =>
  queryOptions({
    queryKey: keys.proposal(proposalId),
    queryFn: () =>
      unwrap(
        getProposalV1ProposalsProposalGet({ path: { proposal: proposalId }, throwOnError: true }),
      ),
  })

/** The ops behind a proposal (its diff only names handles). Its ops never change; its base revision
 * moves when the warehouse rebases it onto a new head (`proposal.updated` invalidates it). */
export const changeSetQuery = (changeSetId: string) =>
  queryOptions({
    queryKey: keys.changeSet(changeSetId),
    queryFn: () =>
      unwrap(
        getChangeSetV1ChangeSetsChangeSetGet({
          path: { change_set: changeSetId },
          throwOnError: true,
        }),
      ),
    staleTime: 60_000,
  })

/** Cost before → after. A 422 (e.g. no prices for the region) is an answer, not a failure. */
export const proposalImpactQuery = (proposalId: string) =>
  queryOptions({
    queryKey: keys.proposalImpact(proposalId),
    queryFn: () =>
      unwrap(
        proposalImpactV1ProposalsProposalImpactGet({
          path: { proposal: proposalId },
          throwOnError: true,
        }),
      ),
    retry: false,
  })

import type { ChangeSetOut, ProposalOut } from '@/shared/api/sdk'

/** Provenance tag for a proposal: the change set's origin, with the client or author as detail. */
export function proposalSource(proposal: ProposalOut, changeSet?: ChangeSetOut) {
  const origin = changeSet?.origin ?? (proposal.createdBy.type === 'agent' ? 'agent' : null)
  return {
    source: origin === 'template' || origin === 'ci' ? origin : (origin ?? 'canvas'),
    detail: proposal.client ?? changeSet?.actor.client ?? null,
  }
}

export function diffCounts(proposal: ProposalOut) {
  return {
    added: proposal.diff.added.length,
    changed: proposal.diff.changed.length + Object.keys(proposal.diff.renamed).length,
    removed: proposal.diff.removed.length,
  }
}

export const STATUS_LABEL: Record<ProposalOut['status'], string> = {
  open: 'Open',
  accepted: 'Accepted',
  rejected: 'Rejected',
  superseded: 'Superseded',
  expired: 'Expired',
}

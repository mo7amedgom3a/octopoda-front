import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'

import { ErrorState, ListSkeleton } from '@/components/feedback'

import { proposalsQuery } from '../api/queries'
import { useOpenProposalId } from '../hooks/useOpenProposalId'
import { ProposalDetail } from './ProposalDetail'
import { ProposalList } from './ProposalList'

/** The panel's Proposals tab: open proposals, or the one under review (`?proposal=` on the canvas). */
export function ProposalsPanel({ arcId }: { arcId: string }) {
  const proposalId = useOpenProposalId()
  const navigate = useNavigate()
  const list = useQuery(proposalsQuery(arcId))
  const toCanvas = (proposal?: string) =>
    void navigate({
      to: '/architectures/$architectureId',
      params: { architectureId: arcId },
      search: proposal ? { proposal } : {},
    })
  if (proposalId)
    return (
      <ProposalDetail
        proposalId={proposalId}
        onBack={() => toCanvas()}
        onClosed={() => toCanvas()}
      />
    )
  if (list.isLoading)
    return (
      <div className="p-3">
        <ListSkeleton rows={3} />
      </div>
    )
  if (list.error)
    return <ErrorState error={list.error} onRetry={() => void list.refetch()} compact />
  const open = (list.data ?? []).filter((p) => p.status === 'open')
  return (
    <div className="flex flex-col">
      <ProposalList proposals={open} onOpen={(p) => toCanvas(p.id)} dense />
      <Link
        to="/architectures/$architectureId/proposals"
        params={{ architectureId: arcId }}
        className="text-ink-3 hover:text-ink text-2xs border-t px-3 py-2"
      >
        All proposals, including decided ones →
      </Link>
    </div>
  )
}

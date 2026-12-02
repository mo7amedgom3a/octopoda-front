import { useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { toast } from 'sonner'

import { isOwnChangeSet } from '@/services/own-changes'
import {
  isAgentChatVisible,
  isAgentRunActive,
  isOwnAgentProposal,
} from '@/services/own-proposals'
import { onRealtime } from '@/services/realtime.service'

/** A new proposal from someone (or something) else: say so, with a way to review it. */
export function useProposalAlerts(arcId: string) {
  const navigate = useNavigate()
  const router = useRouter()
  useEffect(
    () =>
      onRealtime('proposal.created', (event) => {
        if (event.architectureId && event.architectureId !== arcId) return
        const { proposalId, changeSetId } = event.payload
        if (typeof proposalId !== 'string' || isOwnChangeSet(changeSetId)) return
        // Our own agent chat already shows the proposal card; a toast would duplicate it.
        if (isOwnAgentProposal(proposalId)) return
        if (isAgentChatVisible() && isAgentRunActive()) return
        // The import report has its own Review button for the proposal it just made.
        if (router.state.location.pathname.endsWith('/imports')) return
        toast('New proposal to review', {
          id: `proposal-${proposalId}`,
          action: {
            label: 'Review',
            onClick: () =>
              void navigate({
                to: '/architectures/$architectureId',
                params: { architectureId: arcId },
                search: { proposal: proposalId },
              }),
          },
        })
      }),
    [arcId, navigate, router],
  )
}

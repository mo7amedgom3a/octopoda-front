import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { keys } from '@/shared/api/keys'
import { onRealtime, onResync } from '@/services/realtime.service'
import {
  rememberOwnAgentProposal,
  resetAgentProposalSignals,
} from '@/services/own-proposals'

import { parseAgentEvent } from '../schemas/events'
import { useAgentStore } from '../store'

/**
 * One subscription for the studio (FE-07): `agent.*` events → the live store; `agent.done` →
 * refetch the transcript, then drop the live copy so the committed message is the only one on
 * screen. Reconnects refetch too, because events sent while the socket was away are not replayed.
 * Mount once in the architecture layout, next to `useGraphSync`.
 */
export function useAgentStream(arcId: string) {
  const qc = useQueryClient()

  useEffect(() => {
    const off = onRealtime('agent.*', (event) => {
      if (event.architectureId && event.architectureId !== arcId) return
      const parsed = parseAgentEvent(event.type, event.payload)
      if (!parsed) return
      useAgentStore.getState().applyEvent(parsed)
      if (parsed.type === 'agent.proposal') rememberOwnAgentProposal(parsed.proposalId)
      if (parsed.type === 'agent.done') {
        void qc
          .invalidateQueries({ queryKey: keys.agentSession(parsed.sessionId) })
          .then(() => {
            // A paused run stays on screen: its interrupt card is the next thing the person uses.
            if (parsed.status !== 'interrupted') useAgentStore.getState().finishRun(parsed.runId)
          })
      }
    })

    const offResync = onResync((id) => {
      if (id !== arcId) return
      const active = useAgentStore.getState().activeByArch[arcId]
      if (active) void qc.invalidateQueries({ queryKey: keys.agentSession(active) })
    })

    return () => {
      off()
      offResync()
      resetAgentProposalSignals()
    }
  }, [arcId, qc])
}

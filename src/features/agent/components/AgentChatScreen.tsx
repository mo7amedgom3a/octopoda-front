import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import { AgentChat } from './AgentChat'

/** `/architectures/$arcId/agent`: the full-height chat, with the chat id in the URL. */
export function AgentChatScreen({ arcId, sessionId }: { arcId: string; sessionId?: string }) {
  const navigate = useNavigate()
  const onSession = useCallback(
    (id: string | undefined) => {
      void navigate({
        to: '/architectures/$architectureId/agent',
        params: { architectureId: arcId },
        search: id ? { session: id } : {},
        replace: true,
      })
    },
    [navigate, arcId],
  )
  return <AgentChat arcId={arcId} variant="page" sessionId={sessionId} onSession={onSession} />
}

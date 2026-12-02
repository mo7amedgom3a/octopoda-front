import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getSessionV1AgentSessionsSessionGet,
  listAgentsV1AgentsGet,
  unwrap,
} from '@/shared/api/sdk'

/** The agent catalog changes with the runtime, not the architecture: cache it for the session. */
export const agentsQuery = () =>
  queryOptions({
    queryKey: keys.agents(),
    queryFn: () => unwrap(listAgentsV1AgentsGet({ throwOnError: true })),
    staleTime: 5 * 60_000,
  })

/** Transcript (oldest first) and the recent runs with their recorded tool calls. */
export const agentSessionQuery = (sessionId: string) =>
  queryOptions({
    queryKey: keys.agentSession(sessionId),
    queryFn: () =>
      unwrap(
        getSessionV1AgentSessionsSessionGet({
          path: { session: sessionId },
          throwOnError: true,
        }),
      ),
    // The stream patches the live run; the transcript is refetched on done/resync.
    staleTime: 5_000,
  })

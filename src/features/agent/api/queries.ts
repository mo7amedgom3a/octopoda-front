import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getSessionV1AgentSessionsSessionGet,
  listAgentSessionsV1ArchitecturesArchitectureAgentSessionsGet,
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

/** The latest chats of an architecture. Read again each time the list opens. */
export const agentSessionsQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.agentSessions(arcId),
    queryFn: () =>
      unwrap(
        listAgentSessionsV1ArchitecturesArchitectureAgentSessionsGet({
          path: { architecture: arcId },
          query: { limit: 30 },
          throwOnError: true,
        }),
      ),
    staleTime: 0,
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

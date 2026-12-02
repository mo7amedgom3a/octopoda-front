import { createFileRoute } from '@tanstack/react-router'

import { AgentChatScreen } from '@/features/agent'

/** `?session=ses_…`: the chat being shown, so a reload or a shared link opens the same one. */
export const Route = createFileRoute('/architectures/$architectureId/agent')({
  validateSearch: (search: Record<string, unknown>): { session?: string } =>
    typeof search.session === 'string' ? { session: search.session } : {},
  component: function AgentRoute() {
    const { architectureId } = Route.useParams()
    const { session } = Route.useSearch()
    return <AgentChatScreen arcId={architectureId} sessionId={session} />
  },
})

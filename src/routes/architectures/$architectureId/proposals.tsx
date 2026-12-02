import { createFileRoute } from '@tanstack/react-router'

import { ProposalsScreen } from '@/features/proposals'

export const Route = createFileRoute('/architectures/$architectureId/proposals')({
  component: function ProposalsRoute() {
    const { architectureId } = Route.useParams()
    return <ProposalsScreen arcId={architectureId} />
  },
})

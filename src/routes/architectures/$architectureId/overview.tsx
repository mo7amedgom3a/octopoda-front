import { createFileRoute } from '@tanstack/react-router'

import { ArchitectureOverview } from '@/features/insights'

export const Route = createFileRoute('/architectures/$architectureId/overview')({
  component: function OverviewRoute() {
    const { architectureId } = Route.useParams()
    return <ArchitectureOverview architectureId={architectureId} />
  },
})

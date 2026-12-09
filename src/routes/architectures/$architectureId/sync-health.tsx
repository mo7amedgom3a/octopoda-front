import { createFileRoute } from '@tanstack/react-router'

import { SyncHealthScreen } from '@/features/sync-health'

export const Route = createFileRoute('/architectures/$architectureId/sync-health')({
  component: function SyncHealthRoute() {
    const { architectureId } = Route.useParams()
    return <SyncHealthScreen architectureId={architectureId} />
  },
})

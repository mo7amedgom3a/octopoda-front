import { createFileRoute } from '@tanstack/react-router'

import { GitScreen } from '@/features/git'

export const Route = createFileRoute('/architectures/$architectureId/git')({
  component: function GitRoute() {
    const { architectureId } = Route.useParams()
    return <GitScreen architectureId={architectureId} />
  },
})

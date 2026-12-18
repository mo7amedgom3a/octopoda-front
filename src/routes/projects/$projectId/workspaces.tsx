import { createFileRoute } from '@tanstack/react-router'

import { WorkspacesScreen } from '@/features/sandbox'

export const Route = createFileRoute('/projects/$projectId/workspaces')({
  component: function WorkspacesRoute() {
    const { projectId } = Route.useParams()
    return <WorkspacesScreen projectId={projectId} />
  },
})

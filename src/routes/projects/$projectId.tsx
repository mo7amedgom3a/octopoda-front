import { createFileRoute } from '@tanstack/react-router'

import { ProjectScreen } from '@/features/workspace'

export const Route = createFileRoute('/projects/$projectId')({
  component: function ProjectHome() {
    const { projectId } = Route.useParams()
    return <ProjectScreen projectId={projectId} />
  },
})

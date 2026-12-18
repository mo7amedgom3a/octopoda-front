import { createFileRoute } from '@tanstack/react-router'

import { ArchitectureRowStats, ProjectSummary } from '@/features/insights'
import { ProjectScreen } from '@/features/workspace'

export const Route = createFileRoute('/projects/$projectId/')({
  component: function ProjectHome() {
    const { projectId } = Route.useParams()
    return (
      <ProjectScreen
        projectId={projectId}
        summary={<ProjectSummary projectId={projectId} />}
        rowStats={(architectureId) => (
          <ArchitectureRowStats projectId={projectId} architectureId={architectureId} />
        )}
      />
    )
  },
})

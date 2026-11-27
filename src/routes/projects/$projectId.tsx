import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/projects/$projectId')({
  component: function ProjectHome() {
    const { projectId } = Route.useParams()
    return (
      <PagePlaceholder
        title={`Project ${projectId}`}
        description="Architectures and Sync Health."
      />
    )
  },
})

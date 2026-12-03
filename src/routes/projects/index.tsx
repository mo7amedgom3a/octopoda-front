import { createFileRoute } from '@tanstack/react-router'

import { ProjectsScreen } from '@/features/workspace'

export const Route = createFileRoute('/projects/')({
  component: ProjectsScreen,
})

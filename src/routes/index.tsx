import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/')({
  component: () => (
    <PagePlaceholder title="Projects" description="Organizations, projects and architectures." />
  ),
})

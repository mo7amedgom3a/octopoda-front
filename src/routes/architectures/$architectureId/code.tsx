import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/code')({
  component: () => (
    <PagePlaceholder
      title=".octo editor"
      description="Monaco editor with .octo language and diagnostics."
    />
  ),
})

import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/versions')({
  component: () => (
    <PagePlaceholder
      title="Versions"
      description="Immutable versions, diffs and restore-as-proposal."
    />
  ),
})

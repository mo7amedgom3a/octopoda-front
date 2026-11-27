import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/sync-health')({
  component: () => (
    <PagePlaceholder
      title="Sync Health"
      description="Adapter status, lag, coverage and conflicts."
    />
  ),
})

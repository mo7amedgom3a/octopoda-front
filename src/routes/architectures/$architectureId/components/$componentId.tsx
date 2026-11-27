import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/components/$componentId')({
  component: () => (
    <PagePlaceholder
      title="Component record"
      description="Config, provenance, evidence and history."
    />
  ),
})

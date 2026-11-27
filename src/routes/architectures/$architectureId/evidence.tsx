import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/evidence')({
  component: () => (
    <PagePlaceholder title="Evidence" description="Findings and cost pinned to components." />
  ),
})

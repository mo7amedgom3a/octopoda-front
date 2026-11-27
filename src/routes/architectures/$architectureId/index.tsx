import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/')({
  component: () => (
    <PagePlaceholder
      title="Canvas"
      description="Read-only architecture canvas (React Flow + ELK)."
    />
  ),
})

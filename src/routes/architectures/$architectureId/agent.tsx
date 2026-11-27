import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/agent')({
  component: () => <PagePlaceholder title="Agent" description="Propose-only agent chat." />,
})

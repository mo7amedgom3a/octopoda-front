import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/orgs/$org/settings')({
  component: () => (
    <PagePlaceholder title="Settings" description="Tokens, MCP setup, audit and scan policy." />
  ),
})

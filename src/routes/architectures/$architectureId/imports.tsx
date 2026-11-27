import { createFileRoute } from '@tanstack/react-router'

import { PagePlaceholder } from '@/components/layout'

export const Route = createFileRoute('/architectures/$architectureId/imports')({
  component: () => (
    <PagePlaceholder title="Imports" description="Terraform plan.json import jobs." />
  ),
})

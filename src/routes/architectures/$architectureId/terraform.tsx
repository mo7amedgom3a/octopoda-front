import { createFileRoute } from '@tanstack/react-router'

import { TerraformScreen } from '@/features/versions'

export const Route = createFileRoute('/architectures/$architectureId/terraform')({
  component: function TerraformPage() {
    const { architectureId } = Route.useParams()
    return <TerraformScreen architectureId={architectureId} />
  },
})

import { createFileRoute } from '@tanstack/react-router'

import { ArchitectureCanvas } from '@/features/architecture-canvas'
import { ProposalCanvas } from '@/features/proposals'

/** `?proposal=prp_…`: review that proposal as a ghost overlay on the canvas (FE-06). */
export const Route = createFileRoute('/architectures/$architectureId/')({
  validateSearch: (search: Record<string, unknown>): { proposal?: string } =>
    typeof search.proposal === 'string' ? { proposal: search.proposal } : {},
  component: function CanvasRoute() {
    const { architectureId } = Route.useParams()
    const { proposal } = Route.useSearch()
    const navigate = Route.useNavigate()
    const canvas = <ArchitectureCanvas arcId={architectureId} />
    return proposal ? (
      <ProposalCanvas
        arcId={architectureId}
        proposalId={proposal}
        onClose={() => void navigate({ search: {} })}
        fallback={canvas}
      />
    ) : (
      canvas
    )
  },
})

import { createFileRoute } from '@tanstack/react-router'

import { MAIN_PAGE } from '@/canvas/pages'
import { useCanvasUi } from '@/canvas/ui-store'
import { ArchitectureCanvas } from '@/features/architecture-canvas'
import { ProposalCanvas } from '@/features/proposals'

interface CanvasSearch {
  /** Review that proposal as a ghost overlay on the canvas (FE-06). */
  proposal?: string
  /** The canvas page (`network`, `page-…`); absent for the main diagram. */
  page?: string
}

export const Route = createFileRoute('/architectures/$architectureId/')({
  validateSearch: (search: Record<string, unknown>): CanvasSearch => ({
    ...(typeof search.proposal === 'string' ? { proposal: search.proposal } : {}),
    ...(typeof search.page === 'string' ? { page: search.page } : {}),
  }),
  component: function CanvasRoute() {
    const { architectureId } = Route.useParams()
    const { proposal, page } = Route.useSearch()
    const navigate = Route.useNavigate()
    // Links to a proposal don't carry the page; closing it returns to the page that was open.
    const last = useCanvasUi((s) => s.lastPage[architectureId])
    const shown = page ?? (proposal ? last : undefined) ?? MAIN_PAGE
    const open = (next: string) => ({ search: next === MAIN_PAGE ? {} : { page: next } })
    const canvas = (
      <ArchitectureCanvas
        arcId={architectureId}
        pageId={shown}
        onPage={(next) => void navigate(open(next))}
      />
    )
    return proposal ? (
      <ProposalCanvas
        arcId={architectureId}
        proposalId={proposal}
        onClose={() => void navigate(open(shown))}
        fallback={canvas}
      />
    ) : (
      canvas
    )
  },
})

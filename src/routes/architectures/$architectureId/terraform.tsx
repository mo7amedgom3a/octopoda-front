import { createFileRoute } from '@tanstack/react-router'

import { TerraformScreen, type TerraformSearch } from '@/features/versions'

/** Live by default; `?version=ver_…` pins a version, `?proposal=prp_…` diffs a proposal. */
export const Route = createFileRoute('/architectures/$architectureId/terraform')({
  validateSearch: (search: Record<string, unknown>): TerraformSearch => {
    const next: TerraformSearch = {}
    if (typeof search.version === 'string' && search.version) next.version = search.version
    if (typeof search.proposal === 'string' && search.proposal) next.proposal = search.proposal
    return next
  },
  component: function TerraformPage() {
    const { architectureId } = Route.useParams()
    const search = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <TerraformScreen
        architectureId={architectureId}
        search={search}
        onSearch={(next) =>
          void navigate({
            to: '/architectures/$architectureId/terraform',
            params: { architectureId },
            search: next,
            replace: true,
          })
        }
      />
    )
  },
})

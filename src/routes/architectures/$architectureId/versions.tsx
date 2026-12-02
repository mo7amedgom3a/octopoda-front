import { createFileRoute } from '@tanstack/react-router'

import { VersionsScreen, type VersionsSearch } from '@/features/versions'

/** `?from=ver_…&to=ver_…`: the two versions compared on the page. */
export const Route = createFileRoute('/architectures/$architectureId/versions')({
  validateSearch: (search: Record<string, unknown>): VersionsSearch => {
    const next: VersionsSearch = {}
    if (typeof search.from === 'string' && search.from) next.from = search.from
    if (typeof search.to === 'string' && search.to) next.to = search.to
    return next
  },
  component: function VersionsRoute() {
    const { architectureId } = Route.useParams()
    const search = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <VersionsScreen
        architectureId={architectureId}
        search={search}
        onSearch={(next) =>
          void navigate({
            to: '/architectures/$architectureId/versions',
            params: { architectureId },
            search: (prev) => ({ ...prev, ...next }),
            replace: true,
          })
        }
      />
    )
  },
})

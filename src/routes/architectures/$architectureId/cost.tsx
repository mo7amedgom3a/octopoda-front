import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { CostExplorer } from '@/features/cost-explorer'
import { CostScreen, type CostSearch } from '@/features/evidence'
import { costHistoryQuery, CostTrend } from '@/features/insights'

/** `?version=ver_…` (default newest). */
export const Route = createFileRoute('/architectures/$architectureId/cost')({
  validateSearch: (search: Record<string, unknown>): CostSearch =>
    typeof search.version === 'string' && search.version ? { version: search.version } : {},
  component: function CostRoute() {
    const { architectureId } = Route.useParams()
    const search = Route.useSearch()
    const navigate = Route.useNavigate()
    const history = useQuery(costHistoryQuery(architectureId))
    const lastPriced = history.data?.data.filter((p) => p.totalCents != null).at(-1)
    return (
      <CostScreen
        architectureId={architectureId}
        search={search}
        trend={<CostTrend architectureId={architectureId} />}
        explore={<CostExplorer architectureId={architectureId} />}
        defaultVersionId={lastPriced?.versionId}
        onSearch={(next) =>
          void navigate({
            to: '/architectures/$architectureId/cost',
            params: { architectureId },
            search: (prev) => ({ ...prev, ...next }),
            replace: true,
          })
        }
      />
    )
  },
})

import { createFileRoute } from '@tanstack/react-router'

import { OrgArchitectures, type OrgArchitectureFilters } from '@/features/insights'

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

/** `?projectId=prj_…&environment=prod&region=us-east-1` */
export const Route = createFileRoute('/architectures/')({
  validateSearch: (search: Record<string, unknown>): OrgArchitectureFilters => ({
    projectId: str(search.projectId),
    environment: str(search.environment),
    region: str(search.region),
  }),
  component: function OrgArchitecturesRoute() {
    const filters = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <OrgArchitectures
        filters={filters}
        onFilters={(next) => void navigate({ to: '/architectures', search: next, replace: true })}
      />
    )
  },
})

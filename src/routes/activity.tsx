import { createFileRoute } from '@tanstack/react-router'

import { ActivityScreen, type AuditFilters } from '@/features/insights'

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

/** `?projectId=prj_…&action=proposal.accept&actor=…` */
export const Route = createFileRoute('/activity')({
  validateSearch: (search: Record<string, unknown>): AuditFilters => ({
    projectId: str(search.projectId),
    action: str(search.action),
    actor: str(search.actor),
  }),
  component: function ActivityRoute() {
    const filters = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <ActivityScreen
        filters={filters}
        onFilters={(next) => void navigate({ to: '/activity', search: next, replace: true })}
      />
    )
  },
})

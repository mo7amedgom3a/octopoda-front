import { createFileRoute } from '@tanstack/react-router'

import { ImportsScreen } from '@/features/imports'

/** `?job=imp_…`: the import being followed (so a reload or a shared link shows its report). */
export const Route = createFileRoute('/architectures/$architectureId/imports')({
  validateSearch: (search: Record<string, unknown>): { job?: string } =>
    typeof search.job === 'string' ? { job: search.job } : {},
  component: function ImportsRoute() {
    const { architectureId } = Route.useParams()
    const { job } = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <ImportsScreen
        arcId={architectureId}
        jobId={job}
        onJob={(id) => void navigate({ search: id ? { job: id } : {} })}
      />
    )
  },
})

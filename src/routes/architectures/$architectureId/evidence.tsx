import { createFileRoute } from '@tanstack/react-router'

import { EvidenceScreen, isSeverity, type EvidenceSearch } from '@/features/evidence'

/**
 * `?version=ver_…` (default newest) · `?severity=critical|high|medium|low|info` ·
 * `?finding=fnd_…` (the open sheet) · `?run=run_…` (the scan being followed).
 */
export const Route = createFileRoute('/architectures/$architectureId/evidence')({
  validateSearch: (search: Record<string, unknown>): EvidenceSearch => {
    const next: EvidenceSearch = {}
    if (typeof search.version === 'string' && search.version) next.version = search.version
    if (isSeverity(search.severity)) next.severity = search.severity
    if (typeof search.finding === 'string' && search.finding) next.finding = search.finding
    if (typeof search.run === 'string' && search.run) next.run = search.run
    return next
  },
  component: function EvidenceRoute() {
    const { architectureId } = Route.useParams()
    const search = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <EvidenceScreen
        architectureId={architectureId}
        search={search}
        onSearch={(next) =>
          void navigate({
            to: '/architectures/$architectureId/evidence',
            params: { architectureId },
            search: (prev) => ({ ...prev, ...next }),
            replace: true,
          })
        }
      />
    )
  },
})

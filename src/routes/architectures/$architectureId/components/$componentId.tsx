import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { architectureQuery } from '@/features/architecture-canvas'
import { ComponentRecord } from '@/features/component-record'

/** Deep link to a component's record (FE-05): the same inspector, as a page in the studio. */
export const Route = createFileRoute('/architectures/$architectureId/components/$componentId')({
  component: function ComponentRecordRoute() {
    const { architectureId, componentId } = Route.useParams()
    const arc = useQuery(architectureQuery(architectureId))
    return (
      <div className="h-full overflow-auto">
        <div className="mx-auto max-w-xl py-6">
          <Link
            to="/architectures/$architectureId"
            params={{ architectureId }}
            className="text-ink-3 hover:text-ink mb-3 ml-3 inline-flex items-center gap-1 text-xs"
          >
            <ArrowLeft className="size-3.5" /> Canvas
          </Link>
          <div className="bg-surface rounded-lg border">
            <ComponentRecord
              arcId={architectureId}
              componentId={componentId}
              archived={Boolean(arc.data?.archivedAt)}
            />
          </div>
        </div>
      </div>
    )
  },
})

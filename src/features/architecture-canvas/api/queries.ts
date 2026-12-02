import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getArchitectureV1ArchitecturesArchitectureGet,
  getViewV1ArchitecturesArchitectureViewGet,
  unwrap,
} from '@/shared/api/sdk'

export const architectureQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.architecture(arcId),
    queryFn: () =>
      unwrap(
        getArchitectureV1ArchitecturesArchitectureGet({
          path: { architecture: arcId },
          throwOnError: true,
        }),
      ),
  })

/** The canvas document (geometry is the backend's). Refetched on `graph.patched` / `layout.changed`. */
export const viewQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.view(arcId),
    queryFn: () =>
      unwrap(
        getViewV1ArchitecturesArchitectureViewGet({
          path: { architecture: arcId },
          throwOnError: true,
        }),
      ),
    staleTime: 10_000,
  })

export { catalogQuery } from '@/shared/api/catalog'

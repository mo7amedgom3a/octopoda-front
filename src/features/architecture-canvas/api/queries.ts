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

/**
 * The canvas document (geometry is the backend's). Refetched on `graph.patched` / `layout.changed`.
 * `reveal` draws what an organized layout hides or collapses (nothing is changed).
 */
export const viewQuery = (arcId: string, reveal = false) =>
  queryOptions({
    queryKey: reveal ? ([...keys.view(arcId), 'reveal'] as const) : keys.view(arcId),
    queryFn: () =>
      unwrap(
        getViewV1ArchitecturesArchitectureViewGet({
          path: { architecture: arcId },
          query: reveal ? { reveal: true } : undefined,
          throwOnError: true,
        }),
      ),
    staleTime: 10_000,
  })

export { catalogQuery } from '@/shared/api/catalog'

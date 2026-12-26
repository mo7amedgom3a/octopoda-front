import { queryOptions } from '@tanstack/react-query'

import { MAIN_PAGE } from '@/canvas/pages'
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
 * `page` is the canvas page; `reveal` draws what an organized layout hides or collapses (nothing is
 * changed).
 */
export const viewQuery = (arcId: string, page: string = MAIN_PAGE, reveal = false) =>
  queryOptions({
    queryKey: [...keys.view(arcId), page, ...(reveal ? ['reveal'] : [])] as const,
    queryFn: () =>
      unwrap(
        getViewV1ArchitecturesArchitectureViewGet({
          path: { architecture: arcId },
          query: { view: page, ...(reveal ? { reveal } : {}) },
          throwOnError: true,
        }),
      ),
    staleTime: 10_000,
  })

export { catalogQuery } from '@/shared/api/catalog'

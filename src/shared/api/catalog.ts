import { queryOptions } from '@tanstack/react-query'

import { keys } from './keys'
import { type KindOut, listKindDetailsV1CatalogKindsDetailsGet, unwrap } from './sdk'

/**
 * Every kind with its placement and connection rules. The detail endpoint avoids one request per
 * kind; follow its cursor so a catalog larger than one page is never silently truncated.
 */
export const catalogQuery = () =>
  queryOptions({
    queryKey: keys.catalogKinds(),
    queryFn: async (): Promise<Map<string, KindOut>> => {
      const kinds = new Map<string, KindOut>()
      let cursor: string | undefined
      do {
        const page = await unwrap(
          listKindDetailsV1CatalogKindsDetailsGet({
            query: { limit: 500, cursor },
            throwOnError: true,
          }),
        )
        for (const kind of page.data) kinds.set(kind.typeKey, kind)
        cursor = page.nextCursor ?? undefined
      } while (cursor)
      return kinds
    },
    staleTime: Infinity,
    gcTime: Infinity,
  })

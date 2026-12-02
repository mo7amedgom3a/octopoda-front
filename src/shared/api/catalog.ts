import { queryOptions } from '@tanstack/react-query'

import { keys } from './keys'
import {
  getKindV1CatalogKindsTypeKeyGet,
  type KindOut,
  listKindsV1CatalogKindsGet,
  unwrap,
} from './sdk'

/**
 * Every kind with its placement and connection rules. The list endpoint has no rules, so fetch each
 * kind's detail (the catalog is small and changes only with a backend release).
 */
export const catalogQuery = () =>
  queryOptions({
    queryKey: keys.catalogKinds(),
    queryFn: async (): Promise<Map<string, KindOut>> => {
      const page = await unwrap(
        listKindsV1CatalogKindsGet({ query: { limit: 200 }, throwOnError: true }),
      )
      const details = await Promise.all(
        page.data.map((k) =>
          unwrap(
            getKindV1CatalogKindsTypeKeyGet({ path: { type_key: k.typeKey }, throwOnError: true }),
          ),
        ),
      )
      return new Map(details.map((k) => [k.typeKey, k]))
    },
    staleTime: Infinity,
    gcTime: Infinity,
  })

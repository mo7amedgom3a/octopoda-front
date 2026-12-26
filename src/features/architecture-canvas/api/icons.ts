import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  listIconPacksV1CatalogIconPacksGet,
  listIconsV1CatalogIconsGet,
  unwrap,
} from '@/shared/api/sdk'

/** AWS icons come with the catalog; every other choice is an open pack. */
export const AWS = 'aws'

/** Icons for the canvas, best match first, a page at a time. `source`: a pack, AWS, or all. */
export const iconsQuery = (q: string, source: string | null) =>
  infiniteQueryOptions({
    queryKey: keys.catalogIcons({ q, source }),
    queryFn: ({ pageParam }) =>
      unwrap(
        listIconsV1CatalogIconsGet({
          query: {
            q: q || undefined,
            limit: 60,
            cursor: pageParam,
            ...(source === AWS ? { provider: AWS } : source ? { pack: source } : {}),
          },
          throwOnError: true,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })

/** The open packs with their licences, for the filter and the credits. */
export const iconPacksQuery = () =>
  queryOptions({
    queryKey: keys.iconPacks(),
    queryFn: () => unwrap(listIconPacksV1CatalogIconPacksGet({ throwOnError: true })),
    staleTime: Infinity,
  })

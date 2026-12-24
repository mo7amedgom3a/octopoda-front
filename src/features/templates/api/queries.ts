import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getTemplateV1TemplatesSlugGet,
  listTemplatesV1TemplatesGet,
  unwrap,
  type TemplateCategory,
} from '@/shared/api/sdk'

/** The library changes only on deploy, so templates stay fresh for a while. */
const STALE = 5 * 60_000

export interface TemplateFilters {
  q?: string
  category?: TemplateCategory
}

export const templatesQuery = (filters: TemplateFilters = {}) =>
  queryOptions({
    queryKey: keys.templates({ ...filters }),
    queryFn: () =>
      unwrap(
        listTemplatesV1TemplatesGet({
          query: { q: filters.q || undefined, category: filters.category, limit: 50 },
          throwOnError: true,
        }),
      ),
    staleTime: STALE,
  })

export const templateQuery = (slug: string) =>
  queryOptions({
    queryKey: keys.template(slug),
    queryFn: () => unwrap(getTemplateV1TemplatesSlugGet({ path: { slug }, throwOnError: true })),
    staleTime: STALE,
  })

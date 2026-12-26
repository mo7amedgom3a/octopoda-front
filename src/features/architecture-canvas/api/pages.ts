import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import { queryClient } from '@/shared/api/query-client'
import {
  createPageV1ArchitecturesArchitecturePagesPost,
  type CreatePageIn,
  deletePageV1ArchitecturesArchitecturePagesPageDelete,
  listPagesV1ArchitecturesArchitecturePagesGet,
  unwrap,
  updatePageV1ArchitecturesArchitecturePagesPagePatch,
  type UpdatePageIn,
} from '@/shared/api/sdk'

/** The canvas pages in tab order: the built-in ones, then the custom ones. */
export const pagesQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.pages(arcId),
    queryFn: () =>
      unwrap(
        listPagesV1ArchitecturesArchitecturePagesGet({
          path: { architecture: arcId },
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
  })

const refresh = (arcId: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.pages(arcId) }),
    queryClient.invalidateQueries({ queryKey: keys.view(arcId) }),
  ])

export async function createPage(arcId: string, body: CreatePageIn) {
  const page = await unwrap(
    createPageV1ArchitecturesArchitecturePagesPost({
      path: { architecture: arcId },
      body,
      throwOnError: true,
    }),
  )
  await refresh(arcId)
  return page
}

export async function updatePage(arcId: string, page: string, body: UpdatePageIn) {
  const out = await unwrap(
    updatePageV1ArchitecturesArchitecturePagesPagePatch({
      path: { architecture: arcId, page },
      body,
      throwOnError: true,
    }),
  )
  await refresh(arcId)
  return out
}

export async function deletePage(arcId: string, page: string) {
  await deletePageV1ArchitecturesArchitecturePagesPageDelete({
    path: { architecture: arcId, page },
    throwOnError: true,
  })
  // Its view is gone: drop it instead of refetching a page that no longer exists.
  queryClient.removeQueries({ queryKey: [...keys.view(arcId), page] })
  await queryClient.invalidateQueries({ queryKey: keys.pages(arcId) })
}

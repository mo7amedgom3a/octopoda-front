import { queryOptions } from '@tanstack/react-query'

import { ApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import { queryClient } from '@/shared/api/query-client'
import {
  applyCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftApplyPost,
  type CanvasDraftOut,
  createCanvasDraftV1ArchitecturesArchitectureCanvasDraftsPost,
  discardCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftDiscardPost,
  getCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftGet,
  patchAppearanceV1ArchitecturesArchitectureLayoutAppearancePatch,
  previewViewV1ArchitecturesArchitectureViewPreviewPost,
  refreshCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftRefreshPost,
  revertCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftRevertPost,
  type Tone,
  unwrap,
  type ViewOut,
} from '@/shared/api/sdk'

/**
 * Canvas drafts: drawings and looks the agent prepared for a page. The canvas previews one, and a
 * person applies it (drawing and looks in one write) or discards it. The architecture never changes.
 */
export const canvasDraftQuery = (arcId: string, draftId: string) =>
  queryOptions({
    queryKey: [...keys.view(arcId), 'canvas-draft', draftId] as const,
    queryFn: () =>
      unwrap(
        getCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftGet({
          path: { architecture: arcId, draft: draftId },
          throwOnError: true,
        }),
      ),
  })

/** Whether the draft changes how components are laid out (a drawing alone does not). */
export const changesLooks = (draft: CanvasDraftOut | undefined) =>
  Boolean(draft && (draft.hidden || Object.keys(draft.nodes).length > 0))

/** The page with the draft's looks over the stored layout. The drawing comes with the draft. */
export const canvasDraftViewQuery = (
  arcId: string,
  draft: CanvasDraftOut | undefined,
  stored: ViewOut | undefined,
) =>
  queryOptions({
    queryKey: [
      ...keys.view(arcId),
      'canvas-draft-view',
      draft?.id,
      draft?.updatedAt,
      stored?.layoutHash,
      stored?.revision,
    ] as const,
    enabled: changesLooks(draft) && stored?.viewId === draft?.viewId,
    queryFn: () =>
      unwrap(
        previewViewV1ArchitecturesArchitectureViewPreviewPost({
          path: { architecture: arcId },
          body: {
            viewId: draft!.viewId,
            nodes: draft!.nodes,
            hidden: draft!.hidden ?? stored!.hidden ?? [],
            zones: stored!.zones ?? [],
            board: stored!.board ?? null,
          },
          throwOnError: true,
        }),
      ),
  })

type Step = (options: {
  path: { architecture: string; draft: string }
  throwOnError: true
}) => Promise<{ data: CanvasDraftOut }>

const step = (call: Step) => async (arcId: string, draftId: string) => {
  const out = await unwrap(
    call({ path: { architecture: arcId, draft: draftId }, throwOnError: true }),
  )
  await queryClient.invalidateQueries({ queryKey: keys.view(arcId) })
  return out
}

export const applyCanvasDraft = step(
  applyCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftApplyPost,
)
export const discardCanvasDraft = step(
  discardCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftDiscardPost,
)
export const revertCanvasDraft = step(
  revertCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftRevertPost,
)
/** Compute the same changes again on the page as it is now. */
export const refreshCanvasDraft = step(
  refreshCanvasDraftV1ArchitecturesArchitectureCanvasDraftsDraftRefreshPost,
)

/**
 * After the components moved: a preview that moves drawn things off what they now cover, or `null`
 * when nothing is in the way.
 */
export async function clearDrawings(arcId: string, page: string): Promise<CanvasDraftOut | null> {
  try {
    return await unwrap(
      createCanvasDraftV1ArchitecturesArchitectureCanvasDraftsPost({
        path: { architecture: arcId },
        body: { viewId: page, ops: [{ op: 'tidy' }] },
        throwOnError: true,
      }),
    )
  } catch (error) {
    // Refused because nothing would change: the page is clear.
    if (error instanceof ApiError && error.status === 422) return null
    throw error
  }
}

/** Colour components on a page (`null`: back to normal). Nothing moves. */
export async function colourComponents(
  arcId: string,
  page: string,
  sizes: ReadonlyMap<string, { width: number; height: number }>,
  tone: Tone | null,
) {
  await unwrap(
    patchAppearanceV1ArchitecturesArchitectureLayoutAppearancePatch({
      path: { architecture: arcId },
      query: { view: page },
      body: {
        components: Object.fromEntries(
          [...sizes].map(([id, { width, height }]) => [id, { tone, width, height }]),
        ),
      },
      throwOnError: true,
    }),
  )
  await queryClient.invalidateQueries({ queryKey: keys.view(arcId) })
}

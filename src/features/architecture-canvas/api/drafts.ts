import { queryOptions } from '@tanstack/react-query'

import type { FrameId } from '@/canvas/layout/frames'
import { keys } from '@/shared/api/keys'
import { queryClient } from '@/shared/api/query-client'
import {
  applyDraftV1ArchitecturesArchitectureLayoutDraftsDraftApplyPost,
  createDraftV1ArchitecturesArchitectureLayoutDraftsPost,
  createOptionsV1ArchitecturesArchitectureLayoutDraftsOptionsPost,
  discardDraftV1ArchitecturesArchitectureLayoutDraftsDraftDiscardPost,
  type DraftOut,
  listDraftsV1ArchitecturesArchitectureLayoutDraftsGet,
  getDraftV1ArchitecturesArchitectureLayoutDraftsDraftGet,
  previewViewV1ArchitecturesArchitectureViewPreviewPost,
  revertDraftV1ArchitecturesArchitectureLayoutDraftsDraftRevertPost,
  unwrap,
} from '@/shared/api/sdk'

/**
 * Layout drafts (diagram module): the engine (or the diagram agent) plans an arrangement, the canvas
 * previews it, and a person applies it in one layout write, or discards it. Apply can be reverted
 * while nothing newer was written to the layout.
 */
export const draftQuery = (arcId: string, draftId: string) =>
  queryOptions({
    queryKey: [...keys.view(arcId), 'draft', draftId] as const,
    queryFn: () =>
      unwrap(
        getDraftV1ArchitecturesArchitectureLayoutDraftsDraftGet({
          path: { architecture: arcId, draft: draftId },
          throwOnError: true,
        }),
      ),
  })

/** The canvas view drawn with the draft's plan laid over the stored layout (nothing is stored). */
export const draftViewQuery = (arcId: string, draft: DraftOut | undefined) =>
  queryOptions({
    queryKey: [...keys.view(arcId), 'draft-view', draft?.id, draft?.baseLayoutRevision] as const,
    enabled: Boolean(draft),
    queryFn: () => {
      const plan = draft!.plan
      return unwrap(
        previewViewV1ArchitecturesArchitectureViewPreviewPost({
          path: { architecture: arcId },
          body: {
            viewId: draft!.viewId,
            nodes: Object.fromEntries(
              Object.entries(plan.nodes).map(([id, node]) => [
                id,
                { position: node.position, size: node.size, collapsed: node.collapsed },
              ]),
            ),
            hidden: plan.hidden,
            zones: plan.zones,
            board: plan.board,
          },
          throwOnError: true,
        }),
      )
    },
  })

/** Plan an arrangement with the engine alone (instant, no model). */
export async function organizeNow(arcId: string, page: string, frame: FrameId) {
  return unwrap(
    createDraftV1ArchitecturesArchitectureLayoutDraftsPost({
      path: { architecture: arcId },
      body: { intent: { direction: 'LR', frame }, viewId: page },
      throwOnError: true,
    }),
  )
}

/** Plan every arrangement that suits the page: up to three drafts of one group, one recommended. */
export async function compareLayouts(arcId: string, page: string, frame: FrameId) {
  return unwrap(
    createOptionsV1ArchitecturesArchitectureLayoutDraftsOptionsPost({
      path: { architecture: arcId },
      body: { intent: { direction: 'LR', frame }, viewId: page },
      throwOnError: true,
    }),
  )
}

/** The drafts planned together, best first. */
export const draftOptionsQuery = (arcId: string, group: string | undefined) =>
  queryOptions({
    queryKey: [...keys.view(arcId), 'draft-options', group] as const,
    enabled: Boolean(group),
    queryFn: () =>
      unwrap(
        listDraftsV1ArchitecturesArchitectureLayoutDraftsGet({
          path: { architecture: arcId },
          query: { group },
          throwOnError: true,
        }),
      ),
  })

async function settled(arcId: string) {
  await queryClient.invalidateQueries({ queryKey: keys.view(arcId) })
}

export async function applyDraft(arcId: string, draftId: string) {
  const out = await unwrap(
    applyDraftV1ArchitecturesArchitectureLayoutDraftsDraftApplyPost({
      path: { architecture: arcId, draft: draftId },
      throwOnError: true,
    }),
  )
  await settled(arcId)
  return out
}

export async function discardDraft(arcId: string, draftId: string) {
  const out = await unwrap(
    discardDraftV1ArchitecturesArchitectureLayoutDraftsDraftDiscardPost({
      path: { architecture: arcId, draft: draftId },
      throwOnError: true,
    }),
  )
  await settled(arcId)
  return out
}

export async function revertDraft(arcId: string, draftId: string) {
  const out = await unwrap(
    revertDraftV1ArchitecturesArchitectureLayoutDraftsDraftRevertPost({
      path: { architecture: arcId, draft: draftId },
      throwOnError: true,
    }),
  )
  await settled(arcId)
  return out
}

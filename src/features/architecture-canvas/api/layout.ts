import { keys } from '@/shared/api/keys'
import { queryClient } from '@/shared/api/query-client'
import { putLayoutV1ArchitecturesArchitectureLayoutPut, unwrap } from '@/shared/api/sdk'

import type { LayoutBox } from '@/canvas/layout/elk'

/**
 * Save a whole computed layout (every node pinned). Layout writes never bump the graph revision.
 * Tidy up re-places everything, so an organized layout's zones, board and hidden list go with it.
 */
export async function saveLayout(arcId: string, page: string, boxes: Map<string, LayoutBox>) {
  const nodes = Object.fromEntries(
    [...boxes].map(([id, b]) => [
      id,
      {
        position: { x: b.x, y: b.y },
        size: { width: b.width, height: b.height },
        relativeTo: 'parent',
        pinned: true,
      },
    ]),
  )
  await unwrap(
    putLayoutV1ArchitecturesArchitectureLayoutPut({
      path: { architecture: arcId },
      query: { view: page },
      body: { nodes, hidden: [], zones: [], board: {} },
      throwOnError: true,
    }),
  )
  await queryClient.invalidateQueries({ queryKey: keys.view(arcId) })
}

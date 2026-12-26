/** The drawing's items as React Flow nodes. Lines are drawn by `DrawingLines`, not as edges. */
import type { Node } from '@xyflow/react'

import { type Drawing, type DrawingItem, itemRect, type Rects } from './document'

export interface DrawingNodeData extends Record<string, unknown> {
  item: DrawingItem
}
export type DrawingNodeType = Node<DrawingNodeData, 'drawing'>

/**
 * The drawing sits over the architecture (connections are at 2000), or behind it below zero. A line
 * is just under an item with the same `z`.
 */
const layer = (z: number) => (z < 0 ? -50_000 : 3_000) + 2 * z
export const itemLayer = (z: number) => layer(z) + 1
export const lineLayer = layer

export function drawingNodes(
  doc: Drawing,
  components: Rects,
  editable: boolean,
): DrawingNodeType[] {
  return doc.items.map((item) => {
    const { x, y, width, height } = itemRect(item, components)
    return {
      id: item.id,
      type: 'drawing',
      position: { x, y },
      width,
      height,
      zIndex: itemLayer(item.z ?? 0),
      draggable: editable && !item.locked,
      selectable: editable,
      connectable: editable,
      // The drawing deletes its own (`onBeforeDelete` is about the architecture).
      deletable: false,
      focusable: false,
      data: { item },
    }
  })
}

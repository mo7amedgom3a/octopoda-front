/** The drawing's items as React Flow nodes. Lines are drawn by `DrawingLines`, not as edges. */
import type { Node } from '@xyflow/react'

import type { Rect } from '../collisions'
import { type Drawing, type DrawingItem, itemRect, type Rects, styleOf } from './document'
import type { DrawnDiff } from './preview'

export interface DrawingNodeData extends Record<string, unknown> {
  item: DrawingItem
  /** In a preview: what the draft does to it. */
  diff?: DrawnDiff
}
export type DrawingNodeType = Node<DrawingNodeData, 'drawing'>

/**
 * The drawing sits over the architecture (connections are at 2000), or behind it below zero. A line
 * is just under an item with the same `z`.
 */
const layer = (z: number) => (z < 0 ? -50_000 : 3_000) + 2 * z
export const itemLayer = (z: number) => layer(z) + 1
export const lineLayer = layer

/** An empty shape around components: clicks inside it are for them, its border and words are its own. */
function outlines(item: DrawingItem, box: Rect, components: Rects): boolean {
  if (item.type !== 'shape' || styleOf(item).fill !== 'none') return false
  for (const r of components.values()) {
    if (
      r.x >= box.x &&
      r.y >= box.y &&
      r.x + r.width <= box.x + box.width &&
      r.y + r.height <= box.y + box.height
    )
      return true
  }
  return false
}

export function drawingNodes(
  doc: Drawing,
  components: Rects,
  editable: boolean,
  diff?: ReadonlyMap<string, DrawnDiff>,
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
      className: outlines(item, { x, y, width, height }, components) ? 'octo-outline' : undefined,
      data: { item, diff: diff?.get(item.id) },
    }
  })
}

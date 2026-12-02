import { MarkerType } from '@xyflow/react'

import { buildFlow, CONTAINER_SIZE, NODE_SIZE } from '@/canvas/model'
import type { KindOut, ViewOut } from '@/shared/api/sdk'

import { type GhostDiff, placeAdded } from './ghost'

/** Committed view + the proposal: new things go in a column to the right, tagged by diff kind. */
export function ghostModel(view: ViewOut, catalog: ReadonlyMap<string, KindOut>, diff: GhostDiff) {
  const existing = view.components.map((c) => {
    const abs = c.ui.absolutePosition ?? c.ui.position
    return { x: abs.x, y: abs.y, width: c.ui.size.width, height: c.ui.size.height }
  })
  const added = [...diff.components].filter(([, k]) => k === 'added').map(([id]) => id)
  const boxes = placeAdded(existing, diff.union, added, (kind) => {
    const k = catalog.get(kind)
    const isContainer = Boolean(k?.isContainer)
    const size = k?.defaultSize ?? (isContainer ? CONTAINER_SIZE : NODE_SIZE)
    return { width: Number(size.width), height: Number(size.height), isContainer }
  })
  const model = buildFlow({ view, display: diff.union, catalog, overrides: boxes, readOnly: true })
  const nodes = model.nodes.map((n) => {
    const kind = diff.components.get(n.id)
    return {
      ...n,
      // What the proposal touches draws above its neighbours, so nothing it changes is hidden.
      zIndex: kind && !n.data.isContainer ? (n.zIndex ?? 0) + 500 : n.zIndex,
      data: { ...n.data, pending: false, diff: kind },
    }
  })
  const edges = model.edges.map((e) => {
    const kind = diff.edges.get(e.id)
    return {
      ...e,
      data: { intent: e.data?.intent ?? '', pending: false, diff: kind },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 14,
        height: 14,
        color: kind ? `var(--diff-${kind})` : 'var(--edge)',
      },
    }
  })
  return { nodes, edges }
}

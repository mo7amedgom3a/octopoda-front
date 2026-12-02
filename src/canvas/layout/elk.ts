/**
 * "Tidy up": ELK layered layout over the whole hierarchy. Returns every node's box in the backend's
 * layout frame (relative to the parent's content origin), ready for one `PUT …/layout`.
 * ELK is loaded on demand (it's large) and only runs when the person asks.
 */
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'

import type { FlowModel, Padding } from '../model'

export interface LayoutBox {
  x: number
  y: number
  width: number
  height: number
  isContainer: boolean
}

const ROOT_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.layered.spacing.nodeNodeBetweenLayers': '72',
  'elk.spacing.nodeNode': '32',
  'elk.edgeRouting': 'ORTHOGONAL',
}

const pad = (p: Padding) => `[top=${p.top},left=${p.left},bottom=${p.bottom},right=${p.right}]`

export async function computeAutoLayout(model: FlowModel): Promise<Map<string, LayoutBox>> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js')
  const elk = new ELK()

  const elkNodes = new Map<string, ElkNode>()
  for (const node of model.nodes) {
    const rect = model.rects.get(node.id)!
    const padding = model.padding.get(node.id)
    elkNodes.set(node.id, {
      id: node.id,
      width: rect.width,
      height: rect.height,
      children: [],
      layoutOptions: padding
        ? {
            'elk.padding': pad(padding),
            'elk.nodeSize.constraints': 'MINIMUM_SIZE',
            'elk.nodeSize.minimum': `(${rect.width},${rect.height})`,
          }
        : undefined,
    })
  }
  const root: ElkNode = { id: '__root', layoutOptions: ROOT_OPTIONS, children: [], edges: [] }
  for (const node of model.nodes) {
    const parent = model.parentOf.get(node.id)
    const target = parent ? elkNodes.get(parent) : root
    ;(target ?? root).children!.push(elkNodes.get(node.id)!)
  }
  // Containers with children are sized by ELK; drop the fixed size so they can grow or shrink.
  for (const [id, n] of elkNodes) {
    if (model.padding.has(id) && n.children!.length > 0) {
      delete n.width
      delete n.height
    }
  }
  root.edges = model.edges.map((e): ElkExtendedEdge => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target],
  }))

  const laid = await elk.layout(root)
  const out = new Map<string, LayoutBox>()
  const walk = (n: ElkNode, parentPadding: Padding | null) => {
    for (const child of n.children ?? []) {
      out.set(child.id, {
        // ELK coordinates are relative to the parent's top-left; the backend's are relative to
        // the parent's padded content origin.
        x: Math.round((child.x ?? 0) - (parentPadding?.left ?? 0)),
        y: Math.round((child.y ?? 0) - (parentPadding?.top ?? 0)),
        width: Math.round(child.width ?? 0),
        height: Math.round(child.height ?? 0),
        isContainer: model.padding.has(child.id),
      })
      walk(child, model.padding.get(child.id) ?? null)
    }
  }
  walk(laid, null)
  return out
}

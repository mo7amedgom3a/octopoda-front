/**
 * "Tidy up": ELK layered layout, one level of the hierarchy at a time. Returns every node's box in the backend's
 * layout frame (relative to the parent's content origin), ready for one `PUT …/layout`.
 * ELK is loaded on demand (it's large) and only runs when the person asks.
 */
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'

import { CONTAINER_SIZE, type FlowModel, NODE_SIZE, type Padding } from '../model'

export interface LayoutBox {
  x: number
  y: number
  width: number
  height: number
  isContainer: boolean
}

// Every level (the root and each container) is laid out on its own, left to right. Parts that
// aren't connected are packed side by side toward a landscape shape instead of stacked in one
// column. React Flow draws the edges, so only the positions matter.
const LEVEL_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.layered.spacing.nodeNodeBetweenLayers': '72',
  'elk.spacing.nodeNode': '32',
  'elk.separateConnectedComponents': 'true',
  'elk.spacing.componentComponent': '40',
  'elk.aspectRatio': '1.6',
}

/** An edge between two nodes, raised to the level that holds both: [level, fromChild, toChild]. */
export function liftEdge(
  parentOf: Map<string, string | null>,
  source: string,
  target: string,
): [string | null, string, string] | null {
  const chain = (id: string) => {
    const out: string[] = [id]
    for (let p = parentOf.get(id); p; p = parentOf.get(p) ?? null) out.push(p)
    return out
  }
  const up = chain(source)
  const down = chain(target)
  const shared = new Set(down)
  const level = up.find((id) => shared.has(id) && id !== source) ?? null
  if (up.includes(target) || down.includes(source)) return null // one contains the other
  const below = (path: string[]) => path[level ? path.indexOf(level) - 1 : path.length - 1]!
  return [level, below(up), below(down)]
}

const pad = (p: Padding) => `[top=${p.top},left=${p.left},bottom=${p.bottom},right=${p.right}]`

/**
 * The container a node is laid out in. A card can't hold children (a rule under its security
 * group), so those are placed beside the card in the nearest real container, as the backend does.
 */
function layoutParents(model: Pick<FlowModel, 'padding' | 'parentOf'>) {
  const out = new Map<string, string | null>()
  for (const id of model.parentOf.keys()) {
    let p = model.parentOf.get(id) ?? null
    while (p && !model.padding.has(p)) p = model.parentOf.get(p) ?? null
    out.set(id, p)
  }
  return out
}

// A card keeps its size unless it is far larger than a card should be (an older layout could
// stretch one around the children it can't hold).
const MAX_CARD = { width: NODE_SIZE.width * 2, height: NODE_SIZE.height * 2 }

export async function computeAutoLayout(model: FlowModel): Promise<Map<string, LayoutBox>> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js')
  const elk = new ELK()
  const parentOf = layoutParents(model)

  const elkNodes = new Map<string, ElkNode>()
  for (const node of model.nodes) {
    const rect = model.rects.get(node.id)!
    const padding = model.padding.get(node.id)
    elkNodes.set(node.id, {
      id: node.id,
      width: padding ? rect.width : Math.min(rect.width, MAX_CARD.width),
      height: padding ? rect.height : Math.min(rect.height, MAX_CARD.height),
      children: [],
      edges: [],
      layoutOptions: padding
        ? {
            ...LEVEL_OPTIONS,
            'elk.padding': pad(padding),
            'elk.nodeSize.constraints': 'MINIMUM_SIZE',
            // Not its current size: a container should shrink back to fit its children.
            'elk.nodeSize.minimum': `(${CONTAINER_SIZE.width},${CONTAINER_SIZE.height})`,
          }
        : LEVEL_OPTIONS,
    })
  }
  const root: ElkNode = { id: '__root', layoutOptions: LEVEL_OPTIONS, children: [], edges: [] }
  for (const node of model.nodes) {
    const parent = parentOf.get(node.id)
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
  const seen = new Set<string>()
  for (const e of model.edges) {
    const lifted = liftEdge(parentOf, e.source, e.target)
    if (!lifted) continue
    const [level, from, to] = lifted
    const key = `${level}|${from}|${to}`
    if (from === to || seen.has(key)) continue
    seen.add(key)
    const holder = (level ? elkNodes.get(level) : root) ?? root
    holder.edges!.push({ id: `e${seen.size}`, sources: [from], targets: [to] } as ElkExtendedEdge)
  }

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

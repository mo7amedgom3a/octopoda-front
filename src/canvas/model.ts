/**
 * View document (+ the graph store's optimistic state) → React Flow nodes and edges.
 *
 * Geometry is backend-owned (`GET …/view`): we place what it sends and never pack. Two local
 * additions sit on top until the next view arrives:
 *   - `overrides`: where the person just dropped/moved a node (absolute flow coordinates)
 *   - the display graph: pending adds (ghosts), removals (hidden), renames and re-parents
 */
import type { Edge, Node } from '@xyflow/react'

import type { DynamicComponentOut, KindOut, Tone, ViewOut } from '@/shared/api/sdk'
import type { GraphData } from '@/stores/graph'

import { sidesFor } from './collisions'
import { isFiltered, isTree } from './pages'
import { type Point, route, titleOf } from './routing'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

export type DropState = 'ok' | 'invalid' | null

/** Evidence on a node (FE-08): open findings and the version's estimated monthly cost. */
export interface NodeBadge {
  /** The worst open severity, or `null` when the node only has a price. */
  severity: string | null
  findings: number
  costCents: number | null
}

export interface CanvasNodeData extends Record<string, unknown> {
  name: string
  kind: string
  kindLabel: string
  iconUrl: string | null
  category: string | null
  isContainer: boolean
  /** Drawn from an optimistic edit the server hasn't confirmed yet. */
  pending: boolean
  childCount: number
  /** Tint from the view (containers: VPC blue, subnet green…). */
  color?: { background?: string | null; border?: string | null } | null
  /** The colour someone gave it on this page. */
  tone?: Tone | null
  /** Proposal review: what this proposal does to it (green/amber/red ghost). */
  diff?: 'added' | 'changed' | 'removed'
  /** Findings and cost from the latest evidence (FE-08); absent while nothing is scanned. */
  badges?: NodeBadge
  /** A collapsed container: drawn as its title bar; `folded` components are inside it. */
  collapsed?: boolean
  /** Components inside this one the view does not draw (collapsed or hidden by the layout). */
  folded?: number
}

export interface CanvasEdgeData extends Record<string, unknown> {
  intent: string
  pending: boolean
  diff?: 'added' | 'changed' | 'removed'
  /** Worked out from the architecture (IAM, folded helpers): drawn, never editable. */
  derived?: boolean
  /** Request flow: the hop this connection is, counted from where the request comes in. */
  step?: number | null
  /** Drawn to a collapsed or owning component because an end is folded away (not editable). */
  folded?: boolean
  /** The way around cards and titles, from where both ends were when it was worked out. */
  route?: readonly Point[]
}

/** A zone band of an organized layout (edge, compute, data…), drawn behind its level's nodes. */
export interface ZoneNodeData extends Record<string, unknown> {
  key: string
  title: string
}

/** The board of an organized layout: the frame it was sized for (a slide, a page). */
export interface BoardNodeData extends Record<string, unknown> {
  frame: string | null
  width: number
  height: number
}

export type DecorNode = Node<ZoneNodeData, 'zone'> | Node<BoardNodeData, 'board'>

export type CanvasNode = Node<CanvasNodeData>
export type CanvasEdge = Edge<CanvasEdgeData>

export interface FlowModel {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  /** Absolute rectangle of every node (flow coordinates). */
  rects: Map<string, Rect>
  /** Content padding of every container (children are placed relative to the padded origin). */
  padding: Map<string, Padding>
  parentOf: Map<string, string | null>
  kindOf: Map<string, string>
  /** Zone bands and the board: drawn, never selected, dragged or laid out (not in `nodes`). */
  decor: DecorNode[]
}

export const CONTAINER_PADDING: Padding = { top: 48, right: 24, bottom: 24, left: 24 }
export const NODE_SIZE = { width: 220, height: 76 }
export const CONTAINER_SIZE = { width: 320, height: 200 }

export interface BuildInput {
  view: ViewOut
  display: GraphData | null
  catalog: ReadonlyMap<string, KindOut>
  overrides: ReadonlyMap<string, Rect | { x: number; y: number }>
  readOnly?: boolean
  /** Evidence badges by component id (FE-08); omitted by read-only/static renderers. */
  badges?: ReadonlyMap<string, NodeBadge>
}

export function buildFlow({
  view,
  display,
  catalog,
  overrides,
  readOnly,
  badges,
}: BuildInput): FlowModel {
  const rects = new Map<string, Rect>()
  const padding = new Map<string, Padding>()
  const parentOf = new Map<string, string | null>()
  const kindOf = new Map<string, string>()
  const inView = new Map(view.components.map((c) => [c.id, c]))
  // What the layout folds away (hidden, or inside something collapsed): not a pending addition.
  const folded = new Set(view.folded ?? [])
  // A page may leave components and connections out, and a tree page draws no containers.
  const filtered = isFiltered(view)
  const tree = isTree(view)

  interface Item {
    id: string
    kind: string
    name: string
    parentId: string | null
    rect: Rect
    isContainer: boolean
    pending: boolean
    view?: DynamicComponentOut
  }
  const items: Item[] = []

  // Components the server has drawn.
  for (const c of view.components) {
    const live = display?.components[c.id]
    if (display && !live) continue // removed optimistically
    const abs = c.ui.absolutePosition ?? c.ui.position
    const override = overrides.get(c.id)
    items.push({
      id: c.id,
      kind: c.kind,
      name: live?.name ?? c.name,
      parentId: tree ? null : live ? (live.parentId ?? null) : (c.parent?.parentId ?? null),
      rect: {
        x: override?.x ?? abs.x,
        y: override?.y ?? abs.y,
        width: c.ui.size.width,
        height: c.ui.size.height,
      },
      isContainer: Boolean(c.isContainer),
      pending: Boolean(live && live.name !== c.name),
      view: c,
    })
  }

  // Optimistic additions the view doesn't have yet.
  for (const c of Object.values(display?.components ?? {})) {
    if (inView.has(c.id) || folded.has(c.id)) continue
    // Not on this page, unless it was just dropped here.
    if (filtered && !overrides.has(c.id)) continue
    const k = catalog.get(c.kind)
    const isContainer = !tree && Boolean(k?.isContainer)
    const size = k?.defaultSize ?? (isContainer ? CONTAINER_SIZE : NODE_SIZE)
    const at = overrides.get(c.id) ?? { x: 0, y: 0 }
    items.push({
      id: c.id,
      kind: c.kind,
      name: c.name,
      parentId: tree ? null : (c.parentId ?? null),
      rect: {
        x: at.x,
        y: at.y,
        width: 'width' in at ? Number(at.width) : Number(size.width),
        height: 'height' in at ? Number(at.height) : Number(size.height),
      },
      isContainer,
      pending: true,
    })
  }

  const byId = new Map(items.map((i) => [i.id, i]))
  // A parent we can't draw (e.g. removed) makes the child top-level for now.
  for (const i of items) if (i.parentId && !byId.has(i.parentId)) i.parentId = null

  const depth = (i: Item): number => (i.parentId ? 1 + depth(byId.get(i.parentId)!) : 0)
  items.sort((a, b) => depth(a) - depth(b) || Number(b.isContainer) - Number(a.isContainer))

  const children = new Map<string, number>()
  for (const i of items)
    if (i.parentId) children.set(i.parentId, (children.get(i.parentId) ?? 0) + 1)
  // Folded components count towards the drawn container they are inside.
  const foldedInside = new Map<string, number>()
  const parentInGraph = (id: string) =>
    display?.components[id]?.parentId ?? inView.get(id)?.parent?.parentId ?? null
  for (const id of folded) {
    for (let p = parentInGraph(id), guard = 0; p && guard < 64; p = parentInGraph(p), guard++) {
      if (byId.has(p)) {
        foldedInside.set(p, (foldedInside.get(p) ?? 0) + 1)
        break
      }
    }
  }

  const nodes: CanvasNode[] = items.map((i) => {
    rects.set(i.id, i.rect)
    parentOf.set(i.id, i.parentId)
    kindOf.set(i.id, i.kind)
    if (i.isContainer)
      padding.set(i.id, (i.view?.ui.layout.padding as Padding | undefined) ?? CONTAINER_PADDING)
    const parentRect = i.parentId ? byId.get(i.parentId)!.rect : null
    const k = catalog.get(i.kind)
    return {
      id: i.id,
      type: i.isContainer ? 'container' : 'resource',
      position: parentRect
        ? { x: i.rect.x - parentRect.x, y: i.rect.y - parentRect.y }
        : { x: i.rect.x, y: i.rect.y },
      parentId: i.parentId ?? undefined,
      width: i.rect.width,
      height: i.rect.height,
      // Containers step by two so a container's zone bands (2·depth + 1) sit between it and its
      // children; React Flow lifts a child above its parent anyway.
      zIndex: i.isContainer ? 2 * depth(i) : 1000 + depth(i),
      draggable: !readOnly,
      connectable: !readOnly,
      deletable: !readOnly,
      data: {
        name: i.name,
        kind: i.kind,
        kindLabel: k?.displayName ?? i.kind,
        iconUrl: i.view?.iconUrl ?? k?.iconUrl ?? null,
        category: k?.category ?? null,
        isContainer: i.isContainer,
        pending: i.pending,
        childCount: children.get(i.id) ?? 0,
        color: (i.view?.ui.color as CanvasNodeData['color']) ?? null,
        tone: i.view?.ui.tone ?? null,
        badges: badges?.get(i.id),
        collapsed: Boolean(i.view?.ui.collapsed) && i.isContainer,
        folded: foldedInside.get(i.id) ?? 0,
      },
    }
  })

  const edgesInView = new Set(view.connections.map((c) => c.id))
  const edges: CanvasEdge[] = []
  const drawable = (from: string, to: string) => byId.has(from) && byId.has(to)
  // A line goes around the cards and titles between its ends (`routing.ts`); one between a container
  // and something inside it just attaches to the sides that face each other.
  const isFrame = (i: Item) => i.isContainer && !i.view?.ui.collapsed
  const cards = items.filter((i) => !isFrame(i))
  const titles = items.filter(isFrame).map((i) => titleOf(i.rect))
  const inside = (id: string, container: string) => {
    for (let p = parentOf.get(id); p; p = parentOf.get(p)) if (p === container) return true
    return false
  }
  const known = new Map<string, Attached>()
  const attach = (from: string, to: string): Attached => {
    const key = `${from} ${to}`
    let found = known.get(key)
    if (!found) {
      const [a, b] = [byId.get(from)!.rect, byId.get(to)!.rect]
      if (from === to || inside(from, to) || inside(to, from)) found = sidesFor(a, b)
      else {
        const others = cards.filter((i) => i.id !== from && i.id !== to).map((i) => i.rect)
        const way = route(a, b, others, titles)
        found = { source: way.source, target: way.target, route: way.points }
      }
      known.set(key, found)
    }
    return found
  }
  for (const c of view.connections) {
    if (display && !c.derived && !display.connections[c.id]) continue
    if (!drawable(c.fromId, c.toId)) continue
    const edge = edgeOf(
      c.id,
      c.fromId,
      c.toId,
      c.intent,
      false,
      readOnly || c.folded || c.derived,
      attach(c.fromId, c.toId),
    )
    edge.data = { ...edge.data!, folded: c.folded, derived: c.derived, step: c.step }
    edges.push(edge)
  }
  for (const e of Object.values(display?.connections ?? {})) {
    if (filtered && !isPendingEdge(e.id)) continue // the page leaves it out
    if (edgesInView.has(e.id) || !drawable(e.fromId, e.toId)) continue
    if (folded.has(e.fromId) || folded.has(e.toId)) continue
    edges.push(
      edgeOf(e.id, e.fromId, e.toId, e.intent ?? '', true, readOnly, attach(e.fromId, e.toId)),
    )
  }

  const decor = buildDecor(view, (id) => {
    const item = byId.get(id)
    return item ? { rect: item.rect, depth: depth(item) } : null
  })
  return { nodes, edges, rects, padding, parentOf, kindOf, decor }
}

/**
 * The organized layout's board and zone bands as non-interactive nodes. A band inside a container
 * is its child (it moves with it); root bands and the board sit behind everything.
 */
export function buildDecor(
  view: Pick<ViewOut, 'zones' | 'board'>,
  drawn: (id: string) => { rect: Rect; depth: number } | null,
): DecorNode[] {
  const inert = {
    selectable: false,
    draggable: false,
    connectable: false,
    deletable: false,
    focusable: false,
    style: { pointerEvents: 'none' as const },
  }
  const out: DecorNode[] = []
  const board = view.board
  if (board && board.width > 0 && board.height > 0) {
    out.push({
      id: 'decor:board',
      type: 'board',
      position: { x: board.x, y: board.y },
      width: board.width,
      height: board.height,
      zIndex: -3,
      data: { frame: board.frame ?? null, width: board.width, height: board.height },
      ...inert,
    })
  }
  const nested: DecorNode[] = []
  for (const [index, zone] of (view.zones ?? []).entries()) {
    const id = `decor:zone:${zone.parentId ?? 'root'}:${zone.key}:${index}`
    const data = { key: zone.key, title: zone.title }
    const size = { width: zone.rect.width, height: zone.rect.height }
    if (!zone.parentId) {
      out.push({
        id,
        type: 'zone',
        position: { x: zone.rect.x, y: zone.rect.y },
        ...size,
        zIndex: -1,
        data,
        ...inert,
      })
      continue
    }
    const parent = drawn(zone.parentId)
    if (!parent) continue // the level is folded away
    nested.push({
      id,
      type: 'zone',
      parentId: zone.parentId,
      position: { x: zone.rect.x - parent.rect.x, y: zone.rect.y - parent.rect.y },
      ...size,
      zIndex: 2 * parent.depth + 1,
      data,
      ...inert,
    })
  }
  return [...out, ...nested]
}

/** A connection the server hasn't confirmed: it still carries the ref the canvas gave it. */
const isPendingEdge = (id: string) => id.startsWith('edge_')

/** The sides a connection uses, and its way when it was worked out. */
interface Attached {
  source: string
  target: string
  route?: readonly Point[]
}

function edgeOf(
  id: string,
  source: string,
  target: string,
  intent: string,
  pending: boolean,
  readOnly?: boolean,
  at?: Attached,
): CanvasEdge {
  return {
    id,
    source,
    target,
    sourceHandle: at?.source,
    targetHandle: at?.target,
    reconnectable: !readOnly,
    type: 'intent',
    deletable: !readOnly,
    zIndex: 2000,
    data: { intent, pending, route: at?.route },
  }
}

// --- geometry --------------------------------------------------------------------------------

export function contains(rect: Rect, p: { x: number; y: number }) {
  return p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height
}

/** Every id inside `id` (children, grandchildren…). */
export function descendantsOf(model: Pick<FlowModel, 'parentOf'>, id: string): Set<string> {
  const out = new Set<string>()
  let grew = true
  while (grew) {
    grew = false
    for (const [child, parent] of model.parentOf) {
      if (parent && (parent === id || out.has(parent)) && !out.has(child)) {
        out.add(child)
        grew = true
      }
    }
  }
  return out
}

/** The deepest container under `point`, ignoring `exclude` (the dragged node and its subtree). */
export function containerAt(
  model: Pick<FlowModel, 'rects' | 'padding' | 'parentOf'>,
  point: { x: number; y: number },
  exclude: ReadonlySet<string> = new Set(),
): string | null {
  let best: { id: string; depth: number } | null = null
  for (const id of model.padding.keys()) {
    if (exclude.has(id)) continue
    const rect = model.rects.get(id)
    if (!rect || !contains(rect, point)) continue
    let depth = 0
    for (let p = model.parentOf.get(id); p; p = model.parentOf.get(p) ?? null) depth++
    if (!best || depth > best.depth) best = { id, depth }
  }
  return best?.id ?? null
}

/** The topmost non-container component under `point` (dropping onto one is refused). */
export function leafAt(
  model: Pick<FlowModel, 'rects' | 'padding'>,
  point: { x: number; y: number },
  exclude: ReadonlySet<string> = new Set(),
): string | null {
  for (const [id, rect] of model.rects) {
    if (!model.padding.has(id) && !exclude.has(id) && contains(rect, point)) return id
  }
  return null
}

/** Where a parent's children are measured from (its top-left plus padding). */
export function contentOrigin(
  model: Pick<FlowModel, 'rects' | 'padding'>,
  parentId: string | null,
) {
  if (!parentId) return { x: 0, y: 0 }
  const rect = model.rects.get(parentId)
  const pad = model.padding.get(parentId) ?? CONTAINER_PADDING
  return { x: (rect?.x ?? 0) + pad.left, y: (rect?.y ?? 0) + pad.top }
}

/** Absolute flow point → the `position` action's frame (relative to the parent's content origin). */
export function toLayoutPosition(
  model: Pick<FlowModel, 'rects' | 'padding'>,
  parentId: string | null,
  abs: { x: number; y: number },
) {
  const origin = contentOrigin(model, parentId)
  return { x: Math.round(abs.x - origin.x), y: Math.round(abs.y - origin.y) }
}

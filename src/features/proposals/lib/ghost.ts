/**
 * A proposal's diff, worked out on a *copy* of the committed graph (never the store).
 *
 * The proposal's change set carries public ops where new things are named by `tempId` (`t1`) and
 * existing ones by public id (`cmp_…`). We give every new thing a stable local id (`new:t1`),
 * apply the ops to a clone, and compare: what's new is added, what's gone is removed, what an op
 * touched is changed. The canvas then draws the union of both graphs with that tag on each item.
 */
import { applyOps, type GraphData, GraphOpError, type PublicOp } from '@/stores/graph/ops'

export type DiffKind = 'added' | 'changed' | 'removed'

export interface FieldChange {
  path: string
  before: unknown
  after: unknown
}

export interface ComponentChange {
  id: string
  kind: DiffKind
  name: string
  componentKind: string
  parentName: string | null
  fields: FieldChange[]
}

export interface EdgeChange {
  id: string
  kind: DiffKind
  fromName: string
  toName: string
  intent: string
}

export interface GhostDiff {
  /** Committed ∪ proposed: removed items stay so they can be drawn in red. */
  union: GraphData
  components: Map<string, DiffKind>
  edges: Map<string, DiffKind>
  /** For the panel list, in op order. */
  componentChanges: ComponentChange[]
  edgeChanges: EdgeChange[]
}

export type GhostResult = { ok: true; diff: GhostDiff } | { ok: false; reason: string }

const ID_FIELDS = ['targetId', 'parentId', 'fromId', 'toId', 'ownedById'] as const

/** Name new things `new:<tempId>` and point every reference at that name. */
export function localizeOps(ops: PublicOp[]): PublicOp[] {
  const temp = new Map<string, string>()
  ops.forEach((op, i) => {
    if (op.op === 'component.add') {
      const c = op.component as Record<string, unknown>
      const t = (c.tempId as string | null) ?? (c.handle as string) ?? `c${i}`
      temp.set(t, (c.id as string | null) ?? `new:${t}`)
    } else if (op.op === 'edge.add') {
      const e = op.edge as Record<string, unknown>
      const t = (e.tempId as string | null) ?? `e${i}`
      temp.set(t, (e.id as string | null) ?? `new-edge:${t}`)
    }
  })
  const swap = <T extends Record<string, unknown>>(record: T): T => {
    const out: Record<string, unknown> = { ...record }
    for (const f of ID_FIELDS) {
      const v = out[f]
      if (typeof v === 'string' && temp.has(v)) out[f] = temp.get(v)
    }
    return out as T
  }
  return ops.map((op) => {
    if (op.op === 'component.add') {
      const c = swap(op.component as Record<string, unknown>)
      const t = (c.tempId as string | null) ?? (c.handle as string)
      return { ...op, component: { ...c, id: (c.id as string | null) ?? temp.get(t) } }
    }
    if (op.op === 'edge.add') {
      const e = swap(op.edge as Record<string, unknown>)
      const t = e.tempId as string | null
      return { ...op, edge: { ...e, id: (e.id as string | null) ?? (t ? temp.get(t) : null) } }
    }
    return swap(op)
  })
}

function getPointer(target: unknown, path: string): unknown {
  let cursor = target
  for (const raw of path.split('/').filter(Boolean)) {
    const key = raw.replaceAll('~1', '/').replaceAll('~0', '~')
    if (cursor === null || typeof cursor !== 'object') return undefined
    cursor = (cursor as Record<string, unknown>)[key]
  }
  return cursor
}

/** Apply `ops` to a clone of `committed` and tag every component and edge. */
export function ghostDiff(committed: GraphData, rawOps: PublicOp[]): GhostResult {
  const ops = localizeOps(rawOps)
  const proposed = structuredClone(committed)
  try {
    applyOps(proposed, ops, committed.revision + 1)
  } catch (e) {
    if (e instanceof GraphOpError)
      return {
        ok: false,
        reason: 'It changes components that no longer exist, so it can’t be previewed.',
      }
    throw e
  }

  const components = new Map<string, DiffKind>()
  const edges = new Map<string, DiffKind>()
  for (const id of Object.keys(proposed.components))
    if (!committed.components[id]) components.set(id, 'added')
  for (const id of Object.keys(committed.components))
    if (!proposed.components[id]) components.set(id, 'removed')
  for (const id of Object.keys(proposed.connections))
    if (!committed.connections[id]) edges.set(id, 'added')
  for (const id of Object.keys(committed.connections))
    if (!proposed.connections[id]) edges.set(id, 'removed')

  const fields = new Map<string, FieldChange[]>()
  for (const op of ops) {
    const id = op.targetId as string | undefined
    if (!id) continue
    if (op.op === 'component.update' || op.op === 'component.reparent') {
      // Added or removed says it all; every edit to an existing one is listed.
      const tagged = components.get(id)
      if (tagged === 'added' || tagged === 'removed') continue
      components.set(id, 'changed')
      const before = committed.components[id]
      const list = fields.get(id) ?? []
      if (op.op === 'component.update') {
        const path = op.path as string
        list.push({
          path,
          before: getPointer(before, path),
          after: op.unset ? undefined : op.value,
        })
      } else {
        const name = (pid: string | null | undefined) =>
          pid ? (proposed.components[pid]?.name ?? committed.components[pid]?.name ?? pid) : null
        list.push({
          path: '/parentId',
          before: name(before?.parentId),
          after: name(op.parentId as string | null),
        })
      }
      fields.set(id, list)
    } else if (op.op === 'edge.update' && !edges.has(id)) {
      edges.set(id, 'changed')
    }
  }

  // An edit that sets what's already there isn't a change worth showing.
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  for (const [id, list] of fields) {
    const real = list.filter((f) => !same(f.before, f.after))
    fields.set(id, real)
    if (real.length === 0 && components.get(id) === 'changed') components.delete(id)
  }

  const union: GraphData = {
    revision: proposed.revision,
    components: { ...committed.components, ...proposed.components },
    connections: { ...committed.connections, ...proposed.connections },
  }
  const nameOf = (id: string) => union.components[id]?.name ?? id

  const componentChanges: ComponentChange[] = [...components].map(([id, kind]) => {
    const c = union.components[id]!
    return {
      id,
      kind,
      name: c.name,
      componentKind: c.kind,
      parentName: c.parentId ? nameOf(c.parentId) : null,
      fields: fields.get(id) ?? [],
    }
  })
  const edgeChanges: EdgeChange[] = [...edges].map(([id, kind]) => {
    const e = union.connections[id]!
    return {
      id,
      kind,
      fromName: nameOf(e.fromId),
      toName: nameOf(e.toId),
      intent: String(e.intent ?? ''),
    }
  })
  return { ok: true, diff: { union, components, edges, componentChanges, edgeChanges } }
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const GAP = 24
const PAD = { top: 48, right: 24, bottom: 24, left: 24 }

/**
 * Where to draw what the view has no geometry for yet: a column to the right of the diagram.
 * New containers are sized to hold their new children (two per row).
 */
export function placeAdded(
  existing: Box[],
  union: GraphData,
  added: string[],
  sizeOf: (kind: string) => { width: number; height: number; isContainer: boolean },
): Map<string, Box> {
  const out = new Map<string, Box>()
  const isAdded = new Set(added)
  const childrenOf = new Map<string, string[]>()
  for (const id of added) {
    const p = union.components[id]?.parentId
    if (p && isAdded.has(p)) childrenOf.set(p, [...(childrenOf.get(p) ?? []), id])
  }

  const measure = (id: string): { width: number; height: number } => {
    const base = sizeOf(union.components[id]!.kind)
    const kids = childrenOf.get(id) ?? []
    if (!kids.length) return base
    const sizes = kids.map(measure)
    const cols = Math.min(2, kids.length)
    const colW = Math.max(...sizes.map((s) => s.width))
    let height = 0
    for (let r = 0; r < sizes.length; r += cols)
      height += Math.max(...sizes.slice(r, r + cols).map((s) => s.height)) + GAP
    return {
      width: Math.max(base.width, PAD.left + cols * colW + (cols - 1) * GAP + PAD.right),
      height: Math.max(base.height, PAD.top + height - GAP + PAD.bottom),
    }
  }

  const place = (id: string, x: number, y: number) => {
    const size = measure(id)
    out.set(id, { x, y, ...size })
    const kids = childrenOf.get(id) ?? []
    const sizes = kids.map(measure)
    const colW = Math.max(0, ...sizes.map((s) => s.width))
    let rowY = y + PAD.top
    for (let r = 0; r < kids.length; r += 2) {
      const row = kids.slice(r, r + 2)
      row.forEach((k, i) => place(k, x + PAD.left + i * (colW + GAP), rowY))
      rowY += Math.max(...sizes.slice(r, r + 2).map((s) => s.height)) + GAP
    }
  }

  const right = existing.length ? Math.max(...existing.map((b) => b.x + b.width)) + 96 : 0
  let y = existing.length ? Math.min(...existing.map((b) => b.y)) : 0
  for (const id of added) {
    const p = union.components[id]?.parentId
    if (p && isAdded.has(p)) continue // placed inside its new parent
    place(id, right, y)
    y += out.get(id)!.height + GAP
  }
  return out
}

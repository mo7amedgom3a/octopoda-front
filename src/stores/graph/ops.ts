/**
 * Pure graph logic shared by the store and its tests.
 *
 * - `applyOps` applies the public ops carried by `graph.patched` (backend
 *   warehouse/application/serialization.py `public_ops`) to a mutable graph (an immer draft).
 * - `predictOps` turns canvas `ui/actions` into the ops we expect the server to commit, so the
 *   canvas can show the change before the server answers (the optimistic overlay).
 */
import type { ActionsIn, ComponentOut, EdgeOut, Intent } from '@/shared/api/sdk'

export type UiAction = ActionsIn['actions'][number]

export interface GraphData {
  revision: number
  components: Record<string, ComponentOut>
  connections: Record<string, EdgeOut>
}

export interface PublicOp {
  op: string
  [key: string]: unknown
}

export class GraphOpError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GraphOpError'
  }
}

type Draft = Record<string, unknown>

function component(draft: Draft, revision: number): ComponentOut {
  const handle = String(draft.handle ?? draft.id)
  return {
    id: String(draft.id),
    handle,
    name: String(draft.name ?? handle),
    kind: String(draft.kind),
    canonicalKind: (draft.canonicalKind as string | null | undefined) ?? null,
    category: (draft.category as string | null | undefined) ?? null,
    parentId: (draft.parentId as string | null | undefined) ?? null,
    ownedById: (draft.ownedById as string | null | undefined) ?? null,
    overrides: { ...((draft.overrides as object | undefined) ?? {}) },
    tags: { ...((draft.tags as object | undefined) ?? {}) },
    ownership: (draft.ownership as ComponentOut['ownership']) ?? null,
    sourceRefs: (draft.sourceRefs as ComponentOut['sourceRefs']) ?? [],
    lifecycle: (draft.lifecycle as ComponentOut['lifecycle']) ?? 'active',
    revision: null,
    createdRevision: revision,
    updatedRevision: revision,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

function edge(draft: Draft, revision: number): EdgeOut {
  return {
    id: String(draft.id),
    fromId: String(draft.fromId),
    toId: String(draft.toId),
    intent: draft.intent as Intent,
    protocol: (draft.protocol as string | null | undefined) ?? null,
    port: (draft.port as number | null | undefined) ?? null,
    actions: (draft.actions as string[] | undefined) ?? [],
    config: { ...((draft.config as object | undefined) ?? {}) },
    lifecycle: 'active',
    revision: null,
    createdRevision: revision,
    updatedRevision: revision,
  } as EdgeOut
}

/** Set or unset a JSON-pointer path (`/overrides/memory_size`) on a record. */
export function setPointer(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
  unset = false,
) {
  const segments = path
    .split('/')
    .filter(Boolean)
    .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
  if (segments.length === 0) throw new GraphOpError(`Empty path`)
  let cursor: Record<string, unknown> = target
  for (const segment of segments.slice(0, -1)) {
    const next = cursor[segment]
    if (next === null || typeof next !== 'object' || Array.isArray(next)) {
      if (unset) return
      cursor[segment] = {}
    }
    cursor = cursor[segment] as Record<string, unknown>
  }
  const leaf = segments[segments.length - 1]!
  if (unset) delete cursor[leaf]
  else cursor[leaf] = value
}

function removeComponent(graph: GraphData, id: string) {
  delete graph.components[id]
  for (const [edgeId, e] of Object.entries(graph.connections)) {
    if (e.fromId === id || e.toId === id) delete graph.connections[edgeId]
  }
}

/** Every descendant of `id` (children, grandchildren…), deepest first. */
export function descendants(graph: GraphData, id: string): string[] {
  const out: string[] = []
  const walk = (parent: string) => {
    for (const c of Object.values(graph.components)) {
      if (c.parentId === parent) {
        walk(c.id)
        out.push(c.id)
      }
    }
  }
  walk(id)
  return out
}

/**
 * Apply public ops in order. Throws GraphOpError when an op targets something we don't have, which
 * means our replica drifted: the caller refetches.
 */
export function applyOps(graph: GraphData, ops: PublicOp[], revision: number) {
  for (const op of ops) {
    switch (op.op) {
      case 'component.add': {
        const c = component(op.component as Draft, revision)
        graph.components[c.id] = c
        break
      }
      case 'component.update': {
        const c = graph.components[op.targetId as string]
        if (!c) throw new GraphOpError(`component.update: unknown ${String(op.targetId)}`)
        setPointer(
          c as unknown as Record<string, unknown>,
          op.path as string,
          op.value,
          Boolean(op.unset),
        )
        c.updatedRevision = revision
        break
      }
      case 'component.reparent': {
        const c = graph.components[op.targetId as string]
        if (!c) throw new GraphOpError(`component.reparent: unknown ${String(op.targetId)}`)
        c.parentId = (op.parentId as string | null | undefined) ?? null
        c.updatedRevision = revision
        break
      }
      case 'component.remove': {
        if (!graph.components[op.targetId as string]) {
          throw new GraphOpError(`component.remove: unknown ${String(op.targetId)}`)
        }
        removeComponent(graph, op.targetId as string)
        break
      }
      case 'edge.add': {
        const e = edge(op.edge as Draft, revision)
        graph.connections[e.id] = e
        break
      }
      case 'edge.update': {
        const e = graph.connections[op.targetId as string]
        if (!e) throw new GraphOpError(`edge.update: unknown ${String(op.targetId)}`)
        setPointer(
          e as unknown as Record<string, unknown>,
          op.path as string,
          op.value,
          Boolean(op.unset),
        )
        e.updatedRevision = revision
        break
      }
      case 'edge.remove': {
        if (!graph.connections[op.targetId as string]) {
          throw new GraphOpError(`edge.remove: unknown ${String(op.targetId)}`)
        }
        delete graph.connections[op.targetId as string]
        break
      }
      // layout.update, version.create, evidence.attach, proposal.resolve: not graph structure.
      default:
        break
    }
  }
  graph.revision = Math.max(graph.revision, revision)
}

/**
 * The ops we expect for a batch of canvas actions. New components and edges use the action's
 * `ref` as their id until the server confirms. Positions are layout, not graph: no ops.
 */
export function predictOps(actions: UiAction[], graph: GraphData): PublicOp[] {
  const ops: PublicOp[] = []
  for (const a of actions) {
    switch (a.type) {
      case 'add':
        ops.push({
          op: 'component.add',
          component: {
            id: a.ref ?? `tmp_${crypto.randomUUID()}`,
            handle: a.handle ?? a.ref,
            name: a.name ?? a.handle ?? a.kind,
            kind: a.kind,
            parentId: a.parentId ?? null,
            overrides: a.config ?? {},
          },
        })
        break
      case 'update':
        if (a.name != null)
          ops.push({
            op: 'component.update',
            targetId: a.componentId,
            path: '/name',
            value: a.name,
          })
        if (a.handle != null)
          ops.push({
            op: 'component.update',
            targetId: a.componentId,
            path: '/handle',
            value: a.handle,
          })
        for (const [key, value] of Object.entries(a.config ?? {})) {
          ops.push({
            op: 'component.update',
            targetId: a.componentId,
            path: `/overrides/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`,
            value,
            unset: value === null,
          })
        }
        break
      case 'move':
        ops.push({ op: 'component.reparent', targetId: a.componentId, parentId: a.parentId })
        break
      case 'remove':
        if (a.withChildren) {
          for (const child of descendants(graph, a.componentId)) {
            ops.push({ op: 'component.remove', targetId: child, cascade: 'edges' })
          }
        }
        ops.push({ op: 'component.remove', targetId: a.componentId, cascade: 'edges' })
        break
      case 'connect':
        ops.push({
          op: 'edge.add',
          edge: {
            id: a.ref ?? `tmp_${crypto.randomUUID()}`,
            fromId: a.fromId,
            toId: a.toId,
            intent: a.intent ?? null,
            actions: a.actions ?? [],
          },
        })
        break
      case 'disconnect':
        ops.push({ op: 'edge.remove', targetId: a.connectionId })
        break
      case 'position':
        break
    }
  }
  return ops
}

/** Apply predicted ops leniently: a prediction that no longer fits is skipped, never thrown. */
export function applyPredicted(graph: GraphData, ops: PublicOp[]) {
  for (const op of ops) {
    try {
      applyOps(graph, [op], graph.revision)
    } catch {
      // The committed graph moved under us; the server's answer will settle it.
    }
  }
}

/**
 * The actions that undo `actions`, computed against the graph *before* they ran. `idMap` maps the
 * refs of added components/edges to their real ids (from the server's answer). Returns null when
 * the batch can't be undone exactly (e.g. removing a component loses its edges and children).
 */
export function inverseActions(
  actions: UiAction[],
  before: GraphData,
  idMap: Record<string, string>,
): UiAction[] | null {
  const inverse: UiAction[] = []
  for (const a of [...actions].reverse()) {
    switch (a.type) {
      case 'add': {
        const id = a.ref ? idMap[a.ref] : undefined
        if (!id) return null
        inverse.push({ type: 'remove', componentId: id, withChildren: true })
        break
      }
      case 'update': {
        const c = before.components[a.componentId]
        if (!c) return null
        const config: Record<string, unknown> = {}
        for (const key of Object.keys(a.config ?? {})) config[key] = c.overrides[key] ?? null
        inverse.push({
          type: 'update',
          componentId: a.componentId,
          config,
          name: a.name != null ? c.name : null,
          handle: a.handle != null ? c.handle : null,
        })
        break
      }
      case 'move': {
        const c = before.components[a.componentId]
        if (!c) return null
        inverse.push({ type: 'move', componentId: a.componentId, parentId: c.parentId ?? null })
        break
      }
      case 'connect': {
        const id = a.ref ? idMap[a.ref] : undefined
        if (!id) return null
        inverse.push({ type: 'disconnect', connectionId: id })
        break
      }
      case 'disconnect': {
        const e = before.connections[a.connectionId]
        if (!e) return null
        inverse.push({
          type: 'connect',
          fromId: e.fromId,
          toId: e.toId,
          intent: e.intent,
          actions: e.actions,
          ref: `undo_${crypto.randomUUID()}`,
        })
        break
      }
      case 'remove':
        return null
      case 'position':
        break
    }
  }
  return inverse
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The fields `actions` touch that changed between `before` and `after` (someone else's commit).
 * Empty means the edit can be re-applied on `after` without overwriting anyone.
 */
export function overlappingPaths(
  actions: UiAction[],
  before: GraphData,
  after: GraphData,
): string[] {
  const paths: string[] = []
  const gone = (id: string) => before.components[id] && !after.components[id]
  for (const a of actions) {
    switch (a.type) {
      case 'update': {
        const b = before.components[a.componentId]
        const n = after.components[a.componentId]
        if (!b || !n) {
          if (gone(a.componentId)) paths.push(`${a.componentId} (removed)`)
          break
        }
        for (const key of Object.keys(a.config ?? {})) {
          if (!same(b.overrides[key], n.overrides[key])) paths.push(`${b.name} · ${key}`)
        }
        if (a.name != null && b.name !== n.name) paths.push(`${b.name} · name`)
        if (a.handle != null && b.handle !== n.handle) paths.push(`${b.name} · handle`)
        break
      }
      case 'move': {
        const b = before.components[a.componentId]
        const n = after.components[a.componentId]
        if (b && !n) paths.push(`${b.name} (removed)`)
        else if (b && n && b.parentId !== n.parentId) paths.push(`${b.name} · parent`)
        break
      }
      case 'remove':
        if (gone(a.componentId)) break // already gone: nothing to fight over
        if (
          before.components[a.componentId] &&
          !same(before.components[a.componentId], after.components[a.componentId])
        ) {
          paths.push(`${before.components[a.componentId]!.name} (changed)`)
        }
        break
      case 'connect':
        for (const id of [a.fromId, a.toId])
          if (gone(id)) paths.push(`${before.components[id]!.name} (removed)`)
        break
      default:
        break
    }
  }
  return paths
}

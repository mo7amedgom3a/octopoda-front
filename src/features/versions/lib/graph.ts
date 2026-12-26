/**
 * Version graph → the read-only canvas.
 *
 * A version stores revision documents, not a view: there is no stored geometry. We rebuild a
 * `ViewOut` from the documents (public ids are resolved by the versions API), lay it out with the
 * same ELK pass as "Tidy up", and then feed it through `buildFlow`. When a second version is
 * selected the union of both graphs is drawn and the diff is tagged like a proposal (green added,
 * amber changed, red removed).
 */
import { MarkerType } from '@xyflow/react'

import {
  type CanvasEdge,
  type CanvasNode,
  buildFlow,
  CONTAINER_SIZE,
  NODE_SIZE,
} from '@/canvas/model'
import { computeAutoLayout, type LayoutBox } from '@/canvas/layout/elk'
import type {
  ComponentOut,
  DiffOut,
  EdgeOut,
  Intent,
  KindOut,
  Lifecycle,
  RevisionOut,
  VersionGraphOut,
  ViewOut,
} from '@/shared/api/sdk'
import type { GraphData } from '@/stores/graph'

import type { DiffKind } from '../types'

const DEFAULT_PADDING = { top: 48, right: 24, bottom: 24, left: 24 }

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback

const asNullableString = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : null

const asStringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

function componentOf(item: RevisionOut, revision: number, createdAt: string): ComponentOut | null {
  const doc = item.document
  const kind = asString(doc.kind)
  if (!kind) return null
  return {
    id: item.id,
    handle: asString(doc.handle, item.id),
    name: asString(doc.name, asString(doc.handle, item.id)),
    kind,
    canonicalKind: asNullableString(doc.canonicalKind),
    category: asNullableString(doc.category),
    parentId: asNullableString(doc.parentId),
    ownedById: asNullableString(doc.ownedById),
    overrides: asRecord(doc.overrides),
    tags: asRecord(doc.tags) as Record<string, string>,
    ownership: asRecord(doc.ownership) as ComponentOut['ownership'],
    sourceRefs: Array.isArray(doc.sourceRefs) ? (doc.sourceRefs as ComponentOut['sourceRefs']) : [],
    lifecycle: (asString(doc.lifecycle, 'active') as Lifecycle) ?? 'active',
    revision: item.id,
    createdRevision: revision,
    updatedRevision: revision,
    createdAt,
    updatedAt: createdAt,
  }
}

function edgeOf(item: RevisionOut, revision: number): EdgeOut | null {
  const doc = item.document
  const fromId = asNullableString(doc.fromId)
  const toId = asNullableString(doc.toId)
  if (!fromId || !toId) return null
  return {
    id: item.id,
    fromId,
    toId,
    intent: asString(doc.intent, 'depends_on') as Intent,
    protocol: asNullableString(doc.protocol),
    port: typeof doc.port === 'number' ? doc.port : null,
    actions: asStringList(doc.actions),
    config: asRecord(doc.config),
    lifecycle: (asString(doc.lifecycle, 'active') as Lifecycle) ?? 'active',
    revision: item.id,
    createdRevision: revision,
    updatedRevision: revision,
  }
}

/** Revision docs → the graph shape the canvas/store use. */
export function toGraphData(graph: VersionGraphOut): GraphData {
  const revision = graph.version.graphRevision
  const createdAt = graph.version.createdAt
  const components: Record<string, ComponentOut> = {}
  for (const item of graph.components) {
    const component = componentOf(item, revision, createdAt)
    if (component) components[component.id] = component
  }
  const connections: Record<string, EdgeOut> = {}
  for (const item of graph.connections) {
    const connection = edgeOf(item, revision)
    if (connection) connections[connection.id] = connection
  }
  return { revision, components, connections }
}

export interface DiffKinds {
  components: Map<string, DiffKind>
  connections: Map<string, DiffKind>
}

/** The diff response's id lists → one kind per component/connection. */
export function diffKinds(diff: DiffOut | null | undefined): DiffKinds {
  const components = new Map<string, DiffKind>()
  const connections = new Map<string, DiffKind>()
  if (!diff) return { components, connections }
  const add = (target: Map<string, DiffKind>, ids: string[], kind: DiffKind) =>
    ids.forEach((id) => target.set(id, kind))
  add(components, diff.components.added, 'added')
  add(components, diff.components.changed, 'changed')
  add(components, diff.components.removed, 'removed')
  add(connections, diff.connections.added, 'added')
  add(connections, diff.connections.changed, 'changed')
  add(connections, diff.connections.removed, 'removed')
  return { components, connections }
}

/**
 * The graph to draw: the target version plus everything the source version had and the target
 * removed. Removed nodes stay visible as red ghosts so a version diff reads like a proposal.
 */
export function unionGraph(
  to: GraphData,
  from: GraphData | null,
  diff: DiffOut | null | undefined,
): GraphData {
  if (!from || !diff) return to
  const components = { ...to.components }
  const connections = { ...to.connections }
  for (const id of diff.components.removed) {
    const component = from.components[id]
    if (component) components[id] = component
  }
  for (const id of diff.connections.removed) {
    const connection = from.connections[id]
    if (connection) connections[id] = connection
  }
  return { revision: to.revision, components, connections }
}

function sizeOf(kind: string | undefined, catalog: ReadonlyMap<string, KindOut>) {
  const k = kind ? catalog.get(kind) : undefined
  const isContainer = Boolean(k?.isContainer)
  const fallback = isContainer ? CONTAINER_SIZE : NODE_SIZE
  const width = Number(k?.defaultSize?.width ?? fallback.width)
  const height = Number(k?.defaultSize?.height ?? fallback.height)
  return { width, height, isContainer }
}

function buildView(
  graph: GraphData,
  catalog: ReadonlyMap<string, KindOut>,
  boxes?: Map<string, LayoutBox>,
): ViewOut {
  const components: ViewOut['components'] = []
  for (const component of Object.values(graph.components)) {
    const { width, height, isContainer } = sizeOf(component.kind, catalog)
    const box = boxes?.get(component.id)
    const size = box
      ? { width: box.width || width, height: box.height || height }
      : { width, height }
    const position = box ? { x: box.x, y: box.y } : { x: 0, y: 0 }
    components.push({
      id: component.id,
      type: isContainer ? 'container' : 'resource',
      ui: {
        edges: { left: true, right: true },
        position,
        absolutePosition: position,
        size,
        layout: isContainer ? { padding: DEFAULT_PADDING, source: 'auto' } : {},
      },
      resource: {},
      parent: component.parentId ? { parentId: component.parentId } : null,
      children: { childIds: [] },
      version: String(graph.revision),
      handle: component.handle,
      name: component.name,
      kind: component.kind,
      iconUrl: catalog.get(component.kind)?.iconUrl ?? null,
      isContainer,
      lifecycle: component.lifecycle,
    })
  }
  return {
    architectureId: '',
    viewId: 'version',
    page: { id: 'default', title: 'Version', kind: 'main' },
    revision: graph.revision,
    layoutMode: 'auto',
    components,
    connections: Object.values(graph.connections).map((connection) => ({
      id: connection.id,
      fromId: connection.fromId,
      toId: connection.toId,
      intent: connection.intent,
      label: '',
    })),
    viewport: {},
    diagnostics: [],
  }
}

function defaultBox(component: ComponentOut, catalog: ReadonlyMap<string, KindOut>): LayoutBox {
  const { width, height, isContainer } = sizeOf(component.kind, catalog)
  return { x: 0, y: 0, width, height, isContainer }
}

/**
 * Compute absolute boxes. ELK's coordinates are relative to the parent's top-left; the backend
 * frame (and `absolutePosition`) measures children from the parent's padded content origin.
 */
function absoluteBoxes(
  graph: GraphData,
  catalog: ReadonlyMap<string, KindOut>,
  boxes: Map<string, LayoutBox>,
): Map<string, LayoutBox> {
  const out = new Map<string, LayoutBox>()
  const visiting = new Set<string>()
  const resolve = (id: string): LayoutBox => {
    const cached = out.get(id)
    if (cached) return cached
    const component = graph.components[id]
    if (!component) return { x: 0, y: 0, width: 0, height: 0, isContainer: false }
    if (visiting.has(id)) return boxes.get(id) ?? defaultBox(component, catalog)
    visiting.add(id)
    const box = boxes.get(id) ?? defaultBox(component, catalog)
    let x = box.x
    let y = box.y
    const parentId = component.parentId
    if (parentId && parentId !== id && graph.components[parentId]) {
      const parent = resolve(parentId)
      x += parent.x + DEFAULT_PADDING.left
      y += parent.y + DEFAULT_PADDING.top
    }
    const result = { ...box, x, y }
    out.set(id, result)
    visiting.delete(id)
    return result
  }
  for (const id of Object.keys(graph.components)) resolve(id)
  return out
}

function decorate(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  diff: DiffOut | null | undefined,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const kinds = diffKinds(diff)
  return {
    nodes: nodes.map((node) => {
      const kind = kinds.components.get(node.id)
      return {
        ...node,
        zIndex: kind && !node.data.isContainer ? (node.zIndex ?? 0) + 500 : node.zIndex,
        data: { ...node.data, pending: false, diff: kind },
      }
    }),
    edges: edges.map((edge) => {
      const kind = kinds.connections.get(edge.id)
      return {
        ...edge,
        data: { intent: edge.data?.intent ?? '', pending: false, diff: kind },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: kind ? `var(--diff-${kind})` : 'var(--edge)',
        },
      }
    }),
  }
}

export interface VersionFlow {
  view: ViewOut
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

/** Build and lay out a version (or a two-version diff) for the read-only canvas. */
export async function layoutVersionFlow({
  to,
  from,
  diff,
  catalog,
}: {
  to: GraphData
  from: GraphData | null
  diff: DiffOut | null | undefined
  catalog: ReadonlyMap<string, KindOut>
}): Promise<VersionFlow> {
  const graph = unionGraph(to, from, diff)
  const initialView = buildView(graph, catalog)
  const initialModel = buildFlow({
    view: initialView,
    display: null,
    catalog,
    overrides: new Map(),
    readOnly: true,
  })
  let boxes: Map<string, LayoutBox>
  try {
    boxes = await computeAutoLayout(initialModel)
  } catch {
    // ELK is a nicety; overlapping cards still beat a blank page.
    boxes = new Map(
      Object.values(graph.components).map((component, index) => [
        component.id,
        { ...defaultBox(component, catalog), x: (index % 4) * 260, y: Math.floor(index / 4) * 120 },
      ]),
    )
  }
  const positioned = absoluteBoxes(graph, catalog, boxes)
  const view = buildView(graph, catalog, positioned)
  const model = buildFlow({
    view,
    display: null,
    catalog,
    overrides: new Map(),
    readOnly: true,
  })
  const { nodes, edges } = decorate(model.nodes, model.edges, diff)
  return { view, nodes, edges }
}

/** Diff rows for the panel, resolved to names from either side. */
export interface ComponentChange {
  id: string
  name: string
  kind: string
  kindLabel: string
  change: DiffKind
}

export interface EdgeChange {
  id: string
  fromName: string
  toName: string
  intent: string
  change: DiffKind
}

export function describeDiff(
  diff: DiffOut | null | undefined,
  to: GraphData | null,
  from: GraphData | null,
  catalog: ReadonlyMap<string, KindOut>,
): { components: ComponentChange[]; connections: EdgeChange[] } {
  if (!diff) return { components: [], connections: [] }
  const component = (id: string) => to?.components[id] ?? from?.components[id]
  const name = (id: string | undefined) => (id ? (component(id)?.name ?? id) : 'unknown')
  const components: ComponentChange[] = []
  const section = (ids: string[], change: DiffKind) => {
    for (const id of ids) {
      const found = component(id)
      components.push({
        id,
        name: found?.name ?? id,
        kind: found?.kind ?? '',
        kindLabel: found ? (catalog.get(found.kind)?.displayName ?? found.kind) : '',
        change,
      })
    }
  }
  section(diff.components.added, 'added')
  section(diff.components.changed, 'changed')
  section(diff.components.removed, 'removed')

  const connection = (id: string) => to?.connections[id] ?? from?.connections[id]
  const connections: EdgeChange[] = []
  const edgeSection = (ids: string[], change: DiffKind) => {
    for (const id of ids) {
      const found = connection(id)
      connections.push({
        id,
        fromName: name(found?.fromId),
        toName: name(found?.toId),
        intent: found?.intent ?? 'connection',
        change,
      })
    }
  }
  edgeSection(diff.connections.added, 'added')
  edgeSection(diff.connections.changed, 'changed')
  edgeSection(diff.connections.removed, 'removed')
  return { components, connections }
}

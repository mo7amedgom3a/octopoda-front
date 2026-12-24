import '@xyflow/react/dist/base.css'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Background,
  BackgroundVariant,
  type Connection,
  ConnectionMode,
  Controls,
  type Edge,
  MarkerType,
  type Node,
  type NodeChangeset,
  type OnBeforeDelete,
  type OnNodeDrag,
  type FinalConnectionState,
  type OnConnectEnd,
  type OnReconnect,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'
import { Blocks, Download, Eye, Maximize, PanelLeft, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { toast } from 'sonner'

import { edgeTypes } from '@/canvas/edges'
import { computeAutoLayout } from '@/canvas/layout/elk'
import { type FrameId, frameLabel } from '@/canvas/layout/frames'
import {
  buildFlow,
  type CanvasEdge,
  type CanvasNode,
  containerAt,
  descendantsOf,
  type FlowModel,
  leafAt,
  toLayoutPosition,
} from '@/canvas/model'
import { nodeTypes } from '@/canvas/nodes'
import { clampToParent, reconnectEnds, resolveDrop } from '@/canvas/placement'
import { canConnect, canPlace, type Catalog } from '@/canvas/rules'
import { useCanvasUi } from '@/canvas/ui-store'
import { EmptyState, ErrorState, errorMessage } from '@/components/feedback'
import {
  dryRunUiActions,
  submitUiActions,
  undo,
  type ActionIssue,
} from '@/services/changeset.service'
import { keys } from '@/shared/api/keys'
import { usePermission } from '@/shared/auth/permissions'
import { exportCanvasPng } from '@/shared/lib/export-image'
import { askAgent } from '@/shared/lib/agent-commands'
import { listenCanvasCommands } from '@/shared/lib/canvas-commands'
import { useEvidenceBadges } from '@/services/evidence-badges'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { type UiAction, useDisplayGraph, useGraphStore } from '@/stores/graph'

import {
  applyDraft,
  discardDraft,
  draftQuery,
  draftViewQuery,
  organizeNow,
  revertDraft,
} from '../api/drafts'
import { saveLayout } from '../api/layout'
import { architectureQuery, catalogQuery, viewQuery } from '../api/queries'
import { DeleteDialog, type DeleteRequest } from './DeleteDialog'
import { type IntentRequest, IntentPicker } from './IntentPicker'
import { DraftBanner, OrganizeMenu } from './OrganizeControls'
import { KIND_MIME, Palette } from './Palette'

/** The studio canvas (FE-03). */
export function ArchitectureCanvas({ arcId, preview }: { arcId: string; preview?: boolean }) {
  return (
    <ReactFlowProvider>
      <CanvasInner arcId={arcId} preview={preview} />
    </ReactFlowProvider>
  )
}

const DEFAULT_SIZE = { width: 220, height: 76 }
/** Space around the diagram when the view fits it. React Flow reads a bare number as pixels. */
const FIT_MARGIN = 32
const FIT_PADDING = { top: FIT_MARGIN, right: FIT_MARGIN, bottom: FIT_MARGIN, left: FIT_MARGIN }
/** Fit padding that keeps the diagram below an overlay at the top of the canvas, such as the
 * layout-draft banner. */
function fitPadding(canvas: HTMLElement | null) {
  const banner = canvas?.querySelector('[data-testid="layout-draft-banner"]')
  if (!canvas || !banner) return FIT_PADDING
  const below = banner.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top
  return { ...FIT_PADDING, top: Math.max(FIT_MARGIN, Math.ceil(below) + 16) }
}
/** Issues that block an action (warnings such as "expects function_name" don't). */
const blocking = (issues: ActionIssue[]) => issues.filter((i) => i.blocking !== false)

/** `preview`: next to the .octo editor — no palette, the canvas follows the code. */
function CanvasInner({ arcId, preview }: { arcId: string; preview?: boolean }) {
  const qc = useQueryClient()
  const rf = useReactFlow<CanvasNode, CanvasEdge>()
  // An organized layout may hide components; "Show" draws them without changing anything.
  const [reveal, setReveal] = useState(false)
  const stored = useQuery(viewQuery(arcId, reveal))
  // A layout draft being previewed: the canvas shows it (read-only) until it is applied or dropped.
  const [draftId, setDraftId] = useState<string | null>(null)
  const draftQ = useQuery({ ...draftQuery(arcId, draftId ?? ''), enabled: Boolean(draftId) })
  const draftView = useQuery({
    ...draftViewQuery(arcId, draftQ.data),
    enabled: Boolean(draftId && draftQ.data),
  })
  const previewing = Boolean(draftId)
  const view = previewing && draftView.data ? draftView : stored
  const catalogQ = useQuery(catalogQuery())
  const arc = useQuery(architectureQuery(arcId))
  const display = useDisplayGraph()
  const graphStatus = useGraphStore((s) => s.status)
  const undoCount = useGraphStore((s) => s.undoStack.length)
  const select = useGraphStore((s) => s.select)
  const ui = useCanvasUi()
  const canEdit = usePermission('edit')
  const editable = canEdit && !arc.data?.archivedAt
  const readOnly = !editable || previewing
  // FE-08: findings and cost from the latest scan, per component (no badges until one exists).
  const evidence = useEvidenceBadges(arcId)

  const catalog: Catalog = useMemo(() => catalogQ.data ?? new Map(), [catalogQ.data])
  const model = useMemo<FlowModel | null>(
    () =>
      view.data
        ? buildFlow({
            view: view.data,
            display,
            catalog,
            overrides: ui.overrides,
            readOnly,
            badges: evidence,
          })
        : null,
    [view.data, display, catalog, ui.overrides, readOnly, evidence],
  )

  // Overrides the server has acknowledged go once a newer view arrives.
  const prune = ui.prune
  useEffect(() => {
    if (!view.data || !view.dataUpdatedAt) return
    const drawn = new Map(
      view.data.components.map((c) => [c.id, c.ui.absolutePosition ?? c.ui.position]),
    )
    prune(drawn, view.dataUpdatedAt)
  }, [view.data, view.dataUpdatedAt, prune])

  // React Flow owns transient drag state; the model is the truth between drags.
  const [nodes, setNodes, onNodesChange] = useNodesState<CanvasNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<CanvasEdge>([])
  const dragging = useRef(false)
  /** Alt held when the drag started: the node may leave its container for another one. */
  const reparent = useRef(false)
  const applyModel = useCallback(
    (m: FlowModel) => {
      setNodes(() => {
        const selected = new Set(useGraphStore.getState().selection.ids)
        // Zone bands and the board are inert; a band inside a container comes after its parent.
        const decor = m.decor as unknown as CanvasNode[]
        return [
          ...decor.filter((d) => !d.parentId),
          ...m.nodes.map((n) => (selected.has(n.id) ? { ...n, selected: true } : n)),
          ...decor.filter((d) => d.parentId),
        ]
      })
      setEdges((prev) => {
        const selected = new Set(prev.filter((e) => e.selected).map((e) => e.id))
        return m.edges.map((e) => ({
          ...e,
          selected: selected.has(e.id),
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: 'var(--edge)' },
        }))
      })
    },
    [setNodes, setEdges],
  )
  useEffect(() => {
    if (model && !dragging.current) applyModel(model)
  }, [model, applyModel])

  // Selection made elsewhere (inspector, connections list, deep link) shows on the canvas.
  // One source of truth for selection: the graph store. The canvas is controlled — the store sets
  // `selected` on our nodes; clicks arrive as `select` changes and go straight to the store.
  // (React Flow's onSelectionChange reports a lagging copy and ping-pongs with programmatic selection.)
  const selectedIds = useGraphStore((s) => s.selection.ids)
  useEffect(() => {
    const want = new Set(selectedIds)
    setNodes((ns) =>
      ns.some((n) => Boolean(n.selected) !== want.has(n.id))
        ? ns.map((n) =>
            Boolean(n.selected) !== want.has(n.id) ? { ...n, selected: want.has(n.id) } : n,
          )
        : ns,
    )
  }, [selectedIds, setNodes])

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<CanvasNode>) => {
      const selects = changes.getByType('select')
      // Selection is applied by the effect above once the store changes.
      for (const c of selects) changes.remove(c)
      // A dragged child stays inside its container unless the drag is a re-parent (Alt held).
      if (model && dragging.current && !reparent.current) {
        for (const c of changes.getByType('position')) {
          const parent = model.parentOf.get(c.id)
          const rect = model.rects.get(c.id)
          if (c.position && parent && rect)
            c.position = clampToParent(model, parent, rect, c.position)
        }
      }
      onNodesChange(changes)
      if (selects.length === 0) return
      const next = new Set(useGraphStore.getState().selection.ids)
      for (const c of selects) {
        if (c.selected) next.add(c.id)
        else next.delete(c.id)
      }
      select([...next])
    },
    [onNodesChange, select, model],
  )

  const pointer = useRef({ x: 0, y: 0 })
  const [intent, setIntent] = useState<IntentRequest | null>(null)
  const [deleting, setDeleting] = useState<DeleteRequest | null>(null)
  const nameOf = useCallback(
    (id: string) => model?.nodes.find((n) => n.id === id)?.data.name ?? id,
    [model],
  )
  const kindOfParent = (m: FlowModel, parent: string | null) =>
    parent ? (m.kindOf.get(parent) ?? null) : null
  const leafReason = useCallback(
    (m: FlowModel, leaf: string) => {
      const k = catalog.get(m.kindOf.get(leaf) ?? '')
      return `${k?.displayName ?? 'This component'} can't hold other components. Drop it on the canvas or a container.`
    },
    [catalog],
  )

  // --- adding from the palette ---------------------------------------------------------------

  const addAt = useCallback(
    async (kind: string, center: { x: number; y: number }) => {
      if (!model || readOnly) return
      const leaf = leafAt(model, center)
      if (leaf) {
        toast.error(leafReason(model, leaf))
        return
      }
      const parent = containerAt(model, center)
      const verdict = canPlace(catalog, kind, kindOfParent(model, parent))
      if (!verdict.ok) {
        toast.error(verdict.reason)
        return
      }
      const k = catalog.get(kind)
      const size = {
        width: Number(k?.defaultSize?.width ?? DEFAULT_SIZE.width),
        height: Number(k?.defaultSize?.height ?? DEFAULT_SIZE.height),
      }
      const topLeft = { x: center.x - size.width / 2, y: center.y - size.height / 2 }
      const ref = `new_${crypto.randomUUID().slice(0, 8)}`
      ui.override(ref, topLeft)
      const result = await submitUiActions(
        [
          {
            type: 'add',
            kind,
            ref,
            parentId: parent,
            position: { ...toLayoutPosition(model, parent, topLeft), ...size, pinned: true },
          },
        ],
        { label: `Add ${k?.displayName ?? kind}` },
      )
      if (result.ok) {
        const id = (result.out.idMap as Record<string, string>)[ref]
        ui.ack(ref, id)
        if (id) select([id])
      } else {
        ui.forget(ref)
      }
    },
    [model, readOnly, catalog, ui, select, leafReason],
  )

  // Ask the server too (dry run) when the drop target changes; it can veto what the catalog allowed.
  const probe = useRef<{ key: string; timer: ReturnType<typeof setTimeout> | null }>({
    key: '',
    timer: null,
  })
  const confirmDrop = useCallback((key: string, target: string, actions: UiAction[]) => {
    if (probe.current.key === key) return
    probe.current.key = key
    if (probe.current.timer) clearTimeout(probe.current.timer)
    probe.current.timer = setTimeout(async () => {
      const result = await dryRunUiActions(actions)
      if (probe.current.key !== key || result.ok) return
      const issues = result.reason === 'invalid' ? blocking(result.issues) : []
      if (result.reason === 'invalid' && issues.length === 0) return
      useCanvasUi
        .getState()
        .setDrop({ id: target, state: 'invalid', reason: issues[0]?.message ?? result.message })
    }, 180)
  }, [])
  const clearDrop = useCallback(() => {
    probe.current.key = ''
    ui.setDrop(null)
  }, [ui])

  const onDragOver = useCallback(
    (e: React.DragEvent) => {
      const kind = useCanvasUi.getState().draggingKind
      if (!kind || !model || readOnly) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      const point = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      const leaf = leafAt(model, point)
      if (leaf) {
        ui.setDrop({ id: leaf, state: 'invalid', reason: leafReason(model, leaf) })
        return
      }
      const target = containerAt(model, point)
      if (!target) {
        clearDrop()
        return
      }
      const verdict = canPlace(catalog, kind, kindOfParent(model, target))
      ui.setDrop({ id: target, state: verdict.ok ? 'ok' : 'invalid', reason: verdict.reason })
      if (verdict.ok)
        confirmDrop(`${kind}>${target}`, target, [
          { type: 'add', kind, ref: 'probe', parentId: target },
        ])
    },
    [model, readOnly, rf, catalog, ui, confirmDrop, clearDrop, leafReason],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      const kind = e.dataTransfer.getData(KIND_MIME)
      clearDrop()
      ui.setDraggingKind(null)
      if (!kind) return
      e.preventDefault()
      void addAt(kind, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
    },
    [addAt, rf, ui, clearDrop],
  )

  const wrapper = useRef<HTMLDivElement>(null)
  const addAtCenter = useCallback(
    (kind: string) => {
      const r = wrapper.current?.getBoundingClientRect()
      if (!r) return
      void addAt(
        kind,
        rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }),
      )
    },
    [addAt, rf],
  )

  // --- moving ---------------------------------------------------------------------------------

  const dropTargetFor = useCallback(
    (node: Node) => {
      if (!model) return null
      const abs = rf.getInternalNode(node.id)?.internals.positionAbsolute ?? node.position
      const rect = model.rects.get(node.id)
      const center = { x: abs.x + (rect?.width ?? 0) / 2, y: abs.y + (rect?.height ?? 0) / 2 }
      const exclude = new Set([node.id, ...descendantsOf(model, node.id)])
      const parent = containerAt(model, center, exclude)
      const kind = model.kindOf.get(node.id) ?? ''
      return { abs, parent, verdict: canPlace(catalog, kind, kindOfParent(model, parent)) }
    },
    [model, rf, catalog],
  )

  const onNodeDragStart = useCallback<OnNodeDrag<CanvasNode>>((event) => {
    dragging.current = true
    reparent.current = event.altKey
  }, [])

  /** Where a drag may land: a nested node keeps its parent unless the drag is a re-parent. */
  const landing = useCallback(
    (node: Node) => {
      const t = dropTargetFor(node)
      if (!t || !model) return null
      const current = model.parentOf.get(node.id) ?? null
      if (current && !reparent.current) {
        const kind = model.kindOf.get(node.id) ?? ''
        return {
          ...t,
          parent: current,
          verdict: canPlace(catalog, kind, kindOfParent(model, current)),
        }
      }
      return t
    },
    [dropTargetFor, model, catalog],
  )

  const onNodeDrag = useCallback<OnNodeDrag<CanvasNode>>(
    (_, node) => {
      const t = landing(node)
      if (!t || !model) return
      const current = model.parentOf.get(node.id) ?? null
      if (t.parent === current && t.verdict.ok) return clearDrop()
      if (!t.parent) {
        return t.verdict.ok
          ? clearDrop()
          : ui.setDrop({ id: '__canvas', state: 'invalid', reason: t.verdict.reason })
      }
      ui.setDrop({ id: t.parent, state: t.verdict.ok ? 'ok' : 'invalid', reason: t.verdict.reason })
      if (t.verdict.ok) {
        confirmDrop(`${node.id}>${t.parent}`, t.parent, [
          { type: 'move', componentId: node.id, parentId: t.parent },
        ])
      }
    },
    [landing, model, ui, confirmDrop, clearDrop],
  )

  const onNodeDragStop = useCallback<OnNodeDrag<CanvasNode>>(
    async (_, node, dragged) => {
      dragging.current = false
      clearDrop()
      const t = landing(node)
      reparent.current = false
      if (!t || !model) return
      if (!t.verdict.ok) {
        toast.error(t.verdict.reason)
        applyModel(model)
        return
      }
      const oldParent = model.parentOf.get(node.id) ?? null
      const actions: UiAction[] = []
      const moved = t.parent !== oldParent
      if (moved) actions.push({ type: 'move', componentId: node.id, parentId: t.parent })
      // Every dragged node keeps its spot (only the primary one can change parent), moved just
      // enough not to cover a sibling.
      const group = dragged.length > 0 ? dragged : [node]
      const parentFor = (id: string) =>
        id === node.id ? t.parent : (model.parentOf.get(id) ?? null)
      const spots = resolveDrop(
        model,
        group.map((n) => ({
          id: n.id,
          parentId: parentFor(n.id),
          at: rf.getInternalNode(n.id)?.internals.positionAbsolute ?? n.position,
        })),
      )
      for (const n of group) {
        const abs = spots.get(n.id)!
        const parent = parentFor(n.id)
        const rect = model.rects.get(n.id)
        ui.override(n.id, abs)
        actions.push({
          type: 'position',
          componentId: n.id,
          ...toLayoutPosition(model, parent, abs),
          width: rect?.width,
          height: rect?.height,
          pinned: true,
        })
      }
      // Show the resolved spots now (the model catches up when the override lands).
      setNodes((ns) =>
        ns.map((n) => {
          const abs = spots.get(n.id)
          if (!abs) return n
          const parentRect = n.parentId ? model.rects.get(n.parentId) : null
          return {
            ...n,
            position: parentRect ? { x: abs.x - parentRect.x, y: abs.y - parentRect.y } : abs,
          }
        }),
      )
      const result = await submitUiActions(actions, {
        label: moved ? `Move ${node.data.name}` : 'Move',
        quiet: false,
      })
      for (const n of group) {
        if (result.ok) ui.ack(n.id)
        else ui.forget(n.id)
      }
      if (result.ok) void qc.invalidateQueries({ queryKey: keys.view(arcId) })
      else applyModel(model)
    },
    [landing, model, applyModel, setNodes, rf, ui, qc, arcId, clearDrop],
  )

  // --- connecting -----------------------------------------------------------------------------

  // The intent picker calls back into `connect`; a ref breaks the self-reference.
  const connectRef = useRef<(fromId: string, toId: string, chosen?: string) => Promise<void>>(
    async () => {},
  )
  const connect = useCallback(
    async (fromId: string, toId: string, chosen?: string) => {
      const result = await submitUiActions(
        [
          {
            type: 'connect',
            fromId,
            toId,
            intent: chosen ?? null,
            ref: `edge_${crypto.randomUUID().slice(0, 8)}`,
          },
        ],
        { label: 'Connect', quiet: true },
      )
      if (result.ok) return
      if (result.reason === 'invalid') {
        const needsIntent = result.issues.find(
          (i) => i.code === 'OCTO_UI_400_INTENT_REQUIRED' && i.fix?.choices,
        )
        if (needsIntent) {
          setIntent({
            ...pointer.current,
            fromName: nameOf(fromId),
            toName: nameOf(toId),
            choices: needsIntent.fix!.choices!,
            onPick: (i) => void connectRef.current(fromId, toId, i),
          })
          return
        }
      }
      if (result.reason !== 'conflict') toast.error(result.message)
    },
    [nameOf],
  )
  useEffect(() => {
    connectRef.current = connect
  }, [connect])

  const onConnect = useCallback(
    (c: Connection) => {
      if (!model || !c.source || !c.target || c.source === c.target) return
      const from = model.kindOf.get(c.source) ?? ''
      const to = model.kindOf.get(c.target) ?? ''
      const verdict = canConnect(catalog, from, to)
      if (!verdict.ok) {
        toast.error(verdict.reason)
        return
      }
      if (verdict.intents.length > 1) {
        setIntent({
          ...pointer.current,
          fromName: nameOf(c.source),
          toName: nameOf(c.target),
          choices: verdict.intents,
          onPick: (i) => void connect(c.source, c.target, i),
        })
        return
      }
      void connect(c.source, c.target, verdict.intents[0])
    },
    [model, catalog, nameOf, connect],
  )

  // Dragging an end of a connection onto another component re-points it (catalog rules apply).
  const relink = useCallback(
    async (edgeId: string, fromId: string, toId: string, chosen: string) => {
      const result = await submitUiActions(
        [
          { type: 'disconnect', connectionId: edgeId },
          {
            type: 'connect',
            fromId,
            toId,
            intent: chosen,
            ref: `edge_${crypto.randomUUID().slice(0, 8)}`,
          },
        ],
        { label: 'Reconnect', quiet: true },
      )
      if (!result.ok && result.reason !== 'conflict') toast.error(result.message)
    },
    [],
  )

  const repoint = useCallback(
    (old: CanvasEdge, from: string, to: string) => {
      if (!model || readOnly) return
      if (from === to) {
        toast.error("A component can't connect to itself.")
        return
      }
      const verdict = canConnect(catalog, model.kindOf.get(from) ?? '', model.kindOf.get(to) ?? '')
      if (!verdict.ok) {
        toast.error(verdict.reason)
        return
      }
      const kept = old.data?.intent
      if (kept && verdict.intents.includes(kept)) return void relink(old.id, from, to, kept)
      if (verdict.intents.length > 1) {
        setIntent({
          ...pointer.current,
          fromName: nameOf(from),
          toName: nameOf(to),
          choices: verdict.intents,
          onPick: (i) => void relink(old.id, from, to, i),
        })
        return
      }
      if (verdict.intents[0]) void relink(old.id, from, to, verdict.intents[0])
    },
    [model, readOnly, catalog, nameOf, relink],
  )

  const onReconnect = useCallback<OnReconnect<CanvasEdge>>(
    (old, c) => {
      const ends = c.source && c.target ? reconnectEnds(old, c) : null
      if (ends) repoint(old, ends.from, ends.to)
    },
    [repoint],
  )

  // React Flow also reports a dragged edge end to onConnectEnd; that drop belongs to the reconnect.
  const reconnecting = useRef(false)
  const onReconnectStart = useCallback(() => {
    reconnecting.current = true
  }, [])

  // Dropping an end on a component's body (not exactly on a handle) still counts.
  const onReconnectEnd = useCallback(
    (
      event: MouseEvent | TouchEvent,
      old: CanvasEdge,
      _type: unknown,
      state: FinalConnectionState,
    ) => {
      setTimeout(() => (reconnecting.current = false))
      if (state.isValid || !state.fromNode) return
      const to = nodeUnder(event)
      if (!to || to === old.source || to === old.target) return
      // The end that stayed put is where the drag started from.
      if (state.fromNode.id === old.source) repoint(old, old.source, to)
      else repoint(old, to, old.target)
    },
    [repoint],
  )

  const onConnectEnd = useCallback<OnConnectEnd>(
    (event, state) => {
      if (reconnecting.current || state.isValid || !state.fromNode) return
      const to = nodeUnder(event)
      if (to && to !== state.fromNode.id)
        onConnect({ source: state.fromNode.id, target: to, sourceHandle: null, targetHandle: null })
    },
    [onConnect],
  )

  // --- deleting -------------------------------------------------------------------------------

  const onBeforeDelete = useCallback<OnBeforeDelete<CanvasNode, CanvasEdge>>(
    async ({ nodes: ns, edges: es }) => {
      if (!model || readOnly) return false
      const ids = new Set(ns.map((n) => n.id))
      // Only the outermost selected components: their children go with them.
      const roots = ns.filter((n) => {
        for (let p = model.parentOf.get(n.id); p; p = model.parentOf.get(p) ?? null)
          if (ids.has(p)) return false
        return true
      })
      const gone = new Set<string>()
      for (const r of roots) {
        gone.add(r.id)
        descendantsOf(model, r.id).forEach((d) => gone.add(d))
      }
      const edgeActions: UiAction[] = es
        .filter((e) => !gone.has(e.source) && !gone.has(e.target))
        .map((e) => ({ type: 'disconnect', connectionId: e.id }))
      if (roots.length === 0) {
        if (edgeActions.length === 0) return false
        const result = await submitUiActions(edgeActions, { label: 'Disconnect' })
        if (result.ok) {
          toast(
            edgeActions.length === 1
              ? 'Connection removed'
              : `${edgeActions.length} connections removed`,
            {
              action: { label: 'Undo', onClick: () => void undo() },
            },
          )
        }
        return false
      }
      setDeleting({
        names: roots.map((r) => r.data.name),
        nestedCount: gone.size - roots.length,
        onConfirm: () =>
          void submitUiActions(
            [
              ...edgeActions,
              ...roots.map((r): UiAction => ({
                type: 'remove',
                componentId: r.id,
                withChildren: r.data.childCount > 0,
              })),
            ],
            { label: 'Delete' },
          ),
      })
      return false
    },
    [model, readOnly],
  )

  // --- toolbar --------------------------------------------------------------------------------

  const [tidying, setTidying] = useState(false)
  const tidy = useCallback(async () => {
    if (!model) return
    setTidying(true)
    try {
      await saveLayout(arcId, await computeAutoLayout(model))
      toast.success('Layout tidied')
      setTimeout(
        () => void rf.fitView({ padding: fitPadding(wrapper.current), maxZoom: 1, duration: 200 }),
        300,
      )
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setTidying(false)
    }
  }, [model, arcId, rf])

  // --- organize: layout drafts ---------------------------------------------------------------

  const [frame, setFrame] = useState<FrameId>('none')
  const [organizing, setOrganizing] = useState(false)
  const [draftBusy, setDraftBusy] = useState(false)
  const fit = useCallback(
    // Measured when it runs, so a fit under the draft banner keeps the board clear of it.
    () =>
      setTimeout(
        () => void rf.fitView({ padding: fitPadding(wrapper.current), maxZoom: 1, duration: 250 }),
        120,
      ),
    [rf],
  )
  const organize = useCallback(async () => {
    setOrganizing(true)
    try {
      const draft = await organizeNow(arcId, frame)
      setReveal(false)
      setDraftId(draft.id)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setOrganizing(false)
    }
  }, [arcId, frame])
  const organizeWithAi = useCallback(() => {
    const target = frame === 'none' ? '' : ` so it fits a ${frameLabel(frame)}`
    askAgent({
      arcId,
      agent: 'diagram',
      text: `Organize the diagram${target}: group it into zones and lay the main flow out left to right.`,
      context: frame === 'none' ? undefined : { frame },
    })
    toast('The diagram agent is designing a layout', {
      description: 'Preview it from the Agent tab when it is ready.',
    })
  }, [arcId, frame])
  const applyLayout = useCallback(async () => {
    if (!draftId) return
    setDraftBusy(true)
    try {
      await applyDraft(arcId, draftId)
      const applied = draftId
      setDraftId(null)
      fit()
      toast.success('Layout applied', {
        action: {
          label: 'Revert',
          onClick: () =>
            void revertDraft(arcId, applied).then(
              () => toast.success('Layout reverted'),
              (error: unknown) => toast.error(errorMessage(error)),
            ),
        },
      })
    } catch (error) {
      toast.error(errorMessage(error))
      void draftQ.refetch()
    } finally {
      setDraftBusy(false)
    }
  }, [arcId, draftId, draftQ, fit])
  const discardLayout = useCallback(async () => {
    if (!draftId) return
    setDraftBusy(true)
    try {
      await discardDraft(arcId, draftId)
      setDraftId(null)
      fit()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setDraftBusy(false)
    }
  }, [arcId, draftId, fit])
  // Frame the preview once it is drawn.
  const previewHash = previewing ? draftView.data?.layoutHash : undefined
  useEffect(() => {
    if (previewHash) fit()
  }, [previewHash, fit])

  useHotkeys(
    'mod+z',
    (e) => {
      e.preventDefault()
      void undo()
    },
    { enabled: !readOnly },
  )
  useHotkeys(
    'shift+1',
    () => void rf.fitView({ padding: fitPadding(wrapper.current), maxZoom: 1, duration: 200 }),
  )

  // ⌘K palette commands. Wait for the model: a command can arrive before the graph loads.
  const ready = Boolean(model)
  useEffect(() => {
    if (!ready) return
    return listenCanvasCommands((command) => {
      if (command.type === 'tidy') {
        if (!readOnly) void tidy()
        return
      }
      if (command.type === 'preview-layout') {
        setReveal(false)
        setDraftId(command.draftId)
        return
      }
      useGraphStore.getState().select([command.componentId])
      setTimeout(
        () =>
          void rf.fitView({
            nodes: [{ id: command.componentId }],
            padding: '30%',
            maxZoom: 1.2,
            duration: 250,
          }),
        50,
      )
    })
  }, [ready, readOnly, tidy, rf])

  // --- render ---------------------------------------------------------------------------------

  if (stored.error) return <ErrorState error={stored.error} onRetry={() => void stored.refetch()} />
  if (!model || catalogQ.isPending || graphStatus === 'loading') {
    return (
      <div className="flex h-full">
        <Skeleton className="m-4 h-[calc(100%-2rem)] w-56 rounded-lg" />
        <Skeleton className="m-4 ml-0 flex-1 rounded-lg" />
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0">
      {ui.paletteOpen && !readOnly && !preview && <Palette catalog={catalog} onAdd={addAtCenter} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="bg-surface flex h-10 shrink-0 items-center gap-1 border-b px-2">
          {!readOnly && !ui.paletteOpen && !preview && (
            <ToolButton
              label="Components"
              onClick={() => ui.setPaletteOpen(true)}
              icon={PanelLeft}
              text="Components"
            />
          )}
          {editable && !preview && (
            <OrganizeMenu
              frame={frame}
              onFrame={setFrame}
              onTidy={() => void tidy()}
              onOrganize={() => void organize()}
              onOrganizeWithAi={organizeWithAi}
              busy={tidying || organizing}
              disabled={tidying || organizing || previewing || model.nodes.length === 0}
            />
          )}
          <ToolButton
            label="Fit to screen (⇧1)"
            onClick={() =>
              void rf.fitView({ padding: fitPadding(wrapper.current), maxZoom: 1, duration: 200 })
            }
            icon={Maximize}
          />
          <ToolButton
            label="Export as PNG"
            onClick={() =>
              void exportCanvasPng(rf.getNodes(), `${arc.data?.slug ?? 'architecture'}.png`)
            }
            icon={Download}
            disabled={model.nodes.length === 0}
          />
          <div className="ml-auto flex items-center gap-1">
            {!previewing && (view.data?.folded?.length ?? 0) + (reveal ? 1 : 0) > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReveal((on) => !on)}
                data-testid="toggle-hidden"
              >
                <Eye className="size-4" />
                {reveal ? 'Hide again' : `${view.data?.folded?.length ?? 0} hidden · Show`}
              </Button>
            )}
            {previewing ? (
              <Badge variant="secondary">
                <Eye /> Previewing a layout draft
              </Badge>
            ) : readOnly ? (
              <Badge variant="secondary">
                <Eye /> {arc.data?.archivedAt ? 'Archived · view only' : 'View only'}
              </Badge>
            ) : (
              <ToolButton
                label="Undo (⌘Z)"
                onClick={() => void undo()}
                icon={Undo2}
                disabled={undoCount === 0}
              />
            )}
          </div>
        </div>
        <div
          ref={wrapper}
          className="relative min-h-0 flex-1"
          onDragOver={onDragOver}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) clearDrop()
          }}
          onDrop={onDrop}
          onPointerMove={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
          data-testid="canvas"
        >
          {previewing && draftQ.data && (
            <DraftBanner
              draft={draftQ.data}
              busy={draftBusy || draftView.isFetching}
              onApply={() => void applyLayout()}
              onDiscard={() => void discardLayout()}
              onClose={() => setDraftId(null)}
            />
          )}
          {previewing && draftQ.error && (
            <div className="absolute inset-x-3 top-3 z-30">
              <ErrorState error={draftQ.error} onRetry={() => setDraftId(null)} />
            </div>
          )}
          <ReactFlow<CanvasNode, CanvasEdge>
            connectionMode={ConnectionMode.Loose}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStart={onNodeDragStart}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            onConnect={onConnect}
            onReconnect={onReconnect}
            onReconnectStart={onReconnectStart}
            onReconnectEnd={onReconnectEnd}
            onConnectEnd={onConnectEnd}
            edgesReconnectable={!readOnly}
            reconnectRadius={14}
            onBeforeDelete={onBeforeDelete}
            onEdgeMouseEnter={(_, e: Edge) => ui.setHoverEdge(e.id)}
            onEdgeMouseLeave={() => ui.setHoverEdge(null)}
            nodesDraggable={!readOnly}
            nodesConnectable={!readOnly}
            elementsSelectable
            deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
            connectionRadius={24}
            fitView
            fitViewOptions={{ padding: FIT_PADDING, maxZoom: 1 }}
            minZoom={0.2}
            maxZoom={2}
            className="octo-canvas"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={16}
              size={1}
              color="var(--canvas-dot)"
            />
            <Controls showInteractive={false} position="bottom-right" />
          </ReactFlow>
          {model.nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <EmptyState
                icon={Blocks}
                title={readOnly ? 'This architecture is empty' : 'Start your architecture'}
                description={
                  readOnly ? undefined : 'Drag a component from the palette onto the canvas.'
                }
              />
            </div>
          )}
        </div>
      </div>
      {intent && <IntentPicker request={intent} onClose={() => setIntent(null)} />}
      <DeleteDialog request={deleting} onClose={() => setDeleting(null)} />
    </div>
  )
}

function ToolButton({
  label,
  text,
  icon: Icon,
  onClick,
  disabled,
}: {
  label: string
  text?: string
  icon: React.ComponentType<{ className?: string }>
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size={text ? 'sm' : 'icon-sm'}
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
        >
          <Icon className="size-4" />
          {text}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The component card under the pointer (the topmost: a resource above its container). */
function nodeUnder(event: MouseEvent | TouchEvent): string | null {
  const p = 'changedTouches' in event ? event.changedTouches[0] : event
  if (!p) return null
  for (const el of document.elementsFromPoint(p.clientX, p.clientY)) {
    const node = el.closest('.react-flow__node')
    if (node) return node.getAttribute('data-id')
  }
  return null
}

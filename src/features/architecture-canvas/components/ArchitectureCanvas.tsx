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
import {
  Blocks,
  Download,
  Eye,
  Maximize,
  PanelLeft,
  Redo2,
  Shapes,
  Spline,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { toast } from 'sonner'

import {
  connectorEnds,
  type DrawingConnector,
  isDrawing,
  type NewItem,
  remove as removeDrawn,
  thingsOf,
} from '@/canvas/drawing/document'
import { DrawingLines } from '@/canvas/drawing/DrawingLines'
import { addLine, endOn, joinsComponents, newLine } from '@/canvas/drawing/lines'
import { previewDrawing } from '@/canvas/drawing/preview'
import { drawingKey, lastDrawingEdit, useDrawing, useOpenDrawing } from '@/canvas/drawing/store'
import { useDrawingLayer } from '@/canvas/drawing/use-drawing-layer'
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
import { canConnect, canPlace, type Catalog, type Verdict } from '@/canvas/rules'
import { EMPTY_PAGE, insideOf, isTree, MAIN_PAGE } from '@/canvas/pages'
import { mentionOf } from '@/canvas/mentions'
import { useCanvasUi } from '@/canvas/ui-store'
import { EmptyState, ErrorState, errorMessage } from '@/components/feedback'
import {
  dryRunUiActions,
  redo,
  submitUiActions,
  undo,
  type ActionIssue,
} from '@/services/changeset.service'
import { flushDrawing } from '@/services/layout.service'
import { keys } from '@/shared/api/keys'
import { usePermission } from '@/shared/auth/permissions'
import { mentionInChat } from '@/shared/lib/agent-commands'
import type { PageOut, Tone } from '@/shared/api/sdk'
import { exportCanvasImage } from '@/shared/lib/export-image'
import { askAgent } from '@/shared/lib/agent-commands'
import { listenCanvasCommands, queueCanvasCommand } from '@/shared/lib/canvas-commands'
import { useEvidenceBadges } from '@/services/evidence-badges'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { type UiAction, useDisplayGraph, useGraphStore } from '@/stores/graph'

import {
  applyCanvasDraft,
  clearDrawings,
  canvasDraftQuery,
  canvasDraftViewQuery,
  changesLooks,
  colourComponents,
  discardCanvasDraft,
  refreshCanvasDraft,
  revertCanvasDraft,
} from '../api/canvas-drafts'
import {
  applyDraft,
  discardDraft,
  draftQuery,
  draftViewQuery,
  compareLayouts,
  draftOptionsQuery,
  organizeNow,
  revertDraft,
} from '../api/drafts'
import { saveLayout } from '../api/layout'
import { pagesQuery, updatePage } from '../api/pages'
import { architectureQuery, catalogQuery, viewQuery } from '../api/queries'
import { PageContentMenu } from './PageContentMenu'
import { PageTabs } from './PageTabs'
import { DECORATION_MIME } from './Decorations'
import { DrawingToolbar } from './DrawingToolbar'
import { CanvasDraftBanner } from './CanvasDraftBanner'
import { CanvasMenu, type CanvasMenuTarget } from './CanvasMenu'
import { DeleteDialog, type DeleteRequest } from './DeleteDialog'
import { type IntentRequest, IntentPicker } from './IntentPicker'
import { DraftBanner, OrganizeMenu } from './OrganizeControls'
import { KIND_MIME, Palette } from './Palette'

/** The studio canvas (FE-03): one page of the architecture, with the page tabs under it. */
export function ArchitectureCanvas({
  arcId,
  pageId = MAIN_PAGE,
  onPage,
  preview,
}: {
  arcId: string
  pageId?: string
  onPage?: (page: string) => void
  preview?: boolean
}) {
  const pagesQ = useQuery({ ...pagesQuery(arcId), enabled: !preview })
  const pages = pagesQ.data ?? NO_PAGES
  // A page someone deleted (or an old link): the main diagram.
  const gone = pages.length > 0 && !pages.some((p) => p.id === pageId)
  const active = gone ? MAIN_PAGE : pageId
  const canEdit = usePermission('edit')
  const arc = useQuery(architectureQuery(arcId))
  // The layout draft being previewed. Kept here: opening one can switch to the page it is for.
  const [draft, setDraft] = useState<PreviewedDraft | null>(null)
  const setLastPage = useCanvasUi((s) => s.setLastPage)
  useEffect(() => {
    if (!preview) setLastPage(arcId, active)
  }, [preview, arcId, active, setLastPage])
  const go = useCallback((page: string) => onPage?.(page), [onPage])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <ReactFlowProvider key={`${arcId}:${active}`}>
          <CanvasInner
            arcId={arcId}
            pageId={active}
            pages={pages}
            onPage={go}
            draft={draft}
            setDraft={setDraft}
            preview={preview}
          />
        </ReactFlowProvider>
      </div>
      {!preview && pages.length > 0 && (
        <PageTabs
          arcId={arcId}
          pages={pages}
          active={active}
          editable={canEdit && !arc.data?.archivedAt}
          onOpen={(page) => {
            setDraft(null)
            go(page)
          }}
        />
      )}
    </div>
  )
}

/** The draft on the canvas: an arrangement, or drawings and looks. One at a time. */
interface PreviewedDraft {
  kind: 'layout' | 'canvas'
  id: string
}

const NO_PAGES: PageOut[] = []
const DEFAULT_SIZE = { width: 220, height: 76 }
/** Space around the diagram when the view fits it. React Flow reads a bare number as pixels. */
const FIT_MARGIN = 32
const FIT_PADDING = { top: FIT_MARGIN, right: FIT_MARGIN, bottom: FIT_MARGIN, left: FIT_MARGIN }
/** Fit padding that keeps the diagram below an overlay at the top of the canvas, such as the
 * banner of a draft. */
function fitPadding(canvas: HTMLElement | null) {
  const banner = canvas?.querySelector('[data-draft-banner]')
  if (!canvas || !banner) return FIT_PADDING
  const below = banner.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top
  return { ...FIT_PADDING, top: Math.max(FIT_MARGIN, Math.ceil(below) + 16) }
}
/** Issues that block an action (warnings such as "expects function_name" don't). */
const blocking = (issues: ActionIssue[]) => issues.filter((i) => i.blocking !== false)

/** `preview`: next to the .octo editor — no palette, the canvas follows the code. */
function CanvasInner({
  arcId,
  pageId,
  pages,
  onPage,
  draft,
  setDraft,
  preview,
}: {
  arcId: string
  pageId: string
  pages: PageOut[]
  onPage: (page: string) => void
  draft: PreviewedDraft | null
  setDraft: (draft: PreviewedDraft | null) => void
  preview?: boolean
}) {
  const qc = useQueryClient()
  const rf = useReactFlow<CanvasNode, CanvasEdge>()
  // An organized layout may hide components; "Show" draws them without changing anything.
  const [reveal, setReveal] = useState(false)
  const stored = useQuery(viewQuery(arcId, pageId, reveal))
  const draftId = draft?.kind === 'layout' ? draft.id : null
  const canvasDraftId = draft?.kind === 'canvas' ? draft.id : null
  const setDraftId = useCallback(
    (id: string | null) => setDraft(id ? { kind: 'layout', id } : null),
    [setDraft],
  )
  // A layout draft being previewed: the canvas shows it (read-only) until it is applied or dropped.
  const draftQ = useQuery({ ...draftQuery(arcId, draftId ?? ''), enabled: Boolean(draftId) })
  const draftView = useQuery({
    ...draftViewQuery(arcId, draftQ.data),
    enabled: Boolean(draftId && draftQ.data),
  })
  const draftOptions = useQuery(draftOptionsQuery(arcId, draftQ.data?.option?.group))
  // Drawings and looks the agent prepared: the same, with the draft's drawing in place of ours.
  const canvasDraftQ = useQuery({
    ...canvasDraftQuery(arcId, canvasDraftId ?? ''),
    enabled: Boolean(canvasDraftId),
  })
  const canvasDraft = canvasDraftId ? canvasDraftQ.data : undefined
  const canvasDraftView = useQuery(canvasDraftViewQuery(arcId, canvasDraft, stored.data))
  const previewing = Boolean(draft)
  // A draft is for one page: show it there.
  const draftPage = draftId ? draftQ.data?.viewId : canvasDraft?.viewId
  useEffect(() => {
    if (draftPage && draftPage !== pageId) onPage(draftPage)
  }, [draftPage, pageId, onPage])
  const view =
    draftId && draftView.data
      ? draftView
      : changesLooks(canvasDraft) && canvasDraftView.data
        ? canvasDraftView
        : stored
  const catalogQ = useQuery(catalogQuery())
  const arc = useQuery(architectureQuery(arcId))
  const display = useDisplayGraph()
  const graphStatus = useGraphStore((s) => s.status)
  const undoCount = useGraphStore((s) => s.undoStack.length)
  const redoCount = useGraphStore((s) => s.redoStack.length)
  const select = useGraphStore((s) => s.select)
  const ui = useCanvasUi()
  const leavePage = ui.leavePage
  useEffect(() => leavePage, [leavePage])
  const page = pages.find((p) => p.id === pageId)
  const filtered = pageId !== MAIN_PAGE
  const tree = Boolean(stored.data && isTree(stored.data))
  const canEdit = usePermission('edit')
  const editable = canEdit && !arc.data?.archivedAt
  const readOnly = !editable || previewing
  // FE-08: findings and cost from the latest scan, per component (no badges until one exists).
  const evidence = useEvidenceBadges(arcId)

  const catalog: Catalog = useMemo(() => catalogQ.data ?? new Map(), [catalogQ.data])
  const restyled = canvasDraft?.changes.components
  const model = useMemo<FlowModel | null>(() => {
    if (!view.data) return null
    const flow = buildFlow({
      view: view.data,
      display,
      catalog,
      overrides: ui.overrides,
      readOnly,
      badges: evidence,
    })
    if (!restyled?.length) return flow
    const nodes = flow.nodes.map((n) =>
      restyled.includes(n.id) ? { ...n, data: { ...n.data, diff: 'changed' as const } } : n,
    )
    return { ...flow, nodes }
  }, [view.data, display, catalog, ui.overrides, readOnly, evidence, restyled])

  // Icons, text and lines people drew on this page. Never part of the architecture.
  const storedDrawing = stored.data?.drawing
  const drawingPreview = useMemo(
    () => (canvasDraft?.viewId === pageId ? previewDrawing(canvasDraft, storedDrawing) : null),
    [canvasDraft, pageId, storedDrawing],
  )
  const draw = useDrawingLayer({
    arcId,
    pageId,
    loaded: stored.data ? (stored.data.drawing ?? null) : undefined,
    components: model?.rects,
    editable: !readOnly && !preview,
    preview: drawingPreview,
  })
  const history = useOpenDrawing()
  const tool = useDrawing((s) => s.tool)
  const drawn = draw.nodes as unknown as CanvasNode[]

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
        const selected = new Set([
          ...useGraphStore.getState().selection.ids,
          ...useDrawing.getState().selection,
        ])
        const mark = (n: CanvasNode) => (selected.has(n.id) ? { ...n, selected: true } : n)
        // Zone bands and the board are inert; a band inside a container comes after its parent.
        const decor = m.decor as unknown as CanvasNode[]
        return [
          ...decor.filter((d) => !d.parentId),
          ...m.nodes.map(mark),
          ...decor.filter((d) => d.parentId),
          ...drawn.map(mark),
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
    [setNodes, setEdges, drawn],
  )
  useEffect(() => {
    if (model && !dragging.current) applyModel(model)
  }, [model, applyModel])

  // Selection made elsewhere (inspector, connections list, deep link) shows on the canvas.
  // One source of truth for selection: the graph store. The canvas is controlled — the store sets
  // `selected` on our nodes; clicks arrive as `select` changes and go straight to the store.
  // (React Flow's onSelectionChange reports a lagging copy and ping-pongs with programmatic selection.)
  const selectedIds = useGraphStore((s) => s.selection.ids)
  const drawnSelection = draw.selection
  useEffect(() => {
    const want = new Set([...selectedIds, ...drawnSelection])
    setNodes((ns) =>
      ns.some((n) => Boolean(n.selected) !== want.has(n.id))
        ? ns.map((n) =>
            Boolean(n.selected) !== want.has(n.id) ? { ...n, selected: want.has(n.id) } : n,
          )
        : ns,
    )
  }, [selectedIds, drawnSelection, setNodes])
  // Delete must never reach a connection while a drawing is what's selected.
  useEffect(() => {
    if (drawnSelection.length === 0) return
    setEdges((es) => (es.some((e) => e.selected) ? es.map((e) => ({ ...e, selected: false })) : es))
  }, [drawnSelection, setEdges])
  const handleEdgesChange = useCallback<typeof onEdgesChange>(
    (changes) => {
      onEdgesChange(changes)
      if (changes.getByType('select').some((c) => c.selected)) useDrawing.getState().select([])
    },
    [onEdgesChange],
  )
  /** ⌘ or Ctrl held on the last press: a click adds to the selection. */
  const adding = useRef(false)

  const { snapTo, selectItems, carry, drop: dropDrawn, addAt: decorateAt } = draw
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
      if (dragging.current) {
        const moved = changes.getByType('position').filter((c) => c.position)
        const [only] = moved
        if (moved.length === 1 && only?.position && isDrawing(only.id))
          only.position = snapTo(only.id, only.position)
      }
      onNodesChange(changes)
      if (selects.length === 0) return
      selectItems(selects, adding.current)
      const next = new Set(useGraphStore.getState().selection.ids)
      for (const c of selects) {
        if (isDrawing(c.id)) continue
        if (c.selected) next.add(c.id)
        else next.delete(c.id)
      }
      select([...next])
    },
    [onNodesChange, select, model, snapTo, selectItems],
  )

  const canAsk = usePermission('agent') && !arc.data?.archivedAt
  const [menu, setMenu] = useState<CanvasMenuTarget | null>(null)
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

  /** The page's drawing now, after an edit made here. Null when it can't be read. */
  const redraw = useCallback(
    () => qc.fetchQuery({ ...viewQuery(arcId, pageId, reveal), staleTime: 0 }).catch(() => null),
    [qc, arcId, pageId, reveal],
  )
  const openMain = useMemo(
    () => ({ label: 'Main diagram', onClick: () => onPage(MAIN_PAGE) }),
    [onPage],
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
        { label: `Add ${k?.displayName ?? kind}`, viewId: pageId },
      )
      if (result.ok) {
        const id = (result.out.idMap as Record<string, string>)[ref]
        ui.ack(ref, id)
        if (!id) return
        select([id])
        if (!filtered) return
        // A page that lists its components gets the new one; the others show it if it belongs.
        if (page?.kind === 'custom' && !page.content?.all) {
          const listed = page.content?.components ?? []
          await updatePage(arcId, page.id, { content: { components: [...listed, id] } }).catch(
            (error: unknown) => toast.error(errorMessage(error)),
          )
        }
        const now = await redraw()
        if (now && !now.components.some((c) => c.id === id)) {
          ui.forget(id)
          toast(`${k?.displayName ?? 'The component'} was added to the architecture`, {
            description: `${page?.title ?? 'This page'} doesn't show it.`,
            action: openMain,
          })
        }
      } else {
        ui.forget(ref)
      }
    },
    [
      model,
      readOnly,
      catalog,
      ui,
      select,
      leafReason,
      arcId,
      pageId,
      page,
      filtered,
      redraw,
      openMain,
    ],
  )

  // Ask the server too (dry run) when the drop target changes; it can veto what the catalog allowed.
  const probe = useRef<{ key: string; timer: ReturnType<typeof setTimeout> | null }>({
    key: '',
    timer: null,
  })
  const confirmDrop = useCallback(
    (key: string, target: string, actions: UiAction[]) => {
      if (probe.current.key === key) return
      probe.current.key = key
      if (probe.current.timer) clearTimeout(probe.current.timer)
      probe.current.timer = setTimeout(async () => {
        const result = await dryRunUiActions(actions, pageId)
        if (probe.current.key !== key || result.ok) return
        const issues = result.reason === 'invalid' ? blocking(result.issues) : []
        if (result.reason === 'invalid' && issues.length === 0) return
        useCanvasUi
          .getState()
          .setDrop({ id: target, state: 'invalid', reason: issues[0]?.message ?? result.message })
      }, 180)
    },
    [pageId],
  )
  const clearDrop = useCallback(() => {
    probe.current.key = ''
    ui.setDrop(null)
  }, [ui])

  const onDragOver = useCallback(
    (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes(DECORATION_MIME) && !readOnly) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        return
      }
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
      const decoration = e.dataTransfer.getData(DECORATION_MIME)
      if (decoration && !readOnly) {
        e.preventDefault()
        decorateAt(
          JSON.parse(decoration) as NewItem,
          rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
        )
        return
      }
      const kind = e.dataTransfer.getData(KIND_MIME)
      clearDrop()
      ui.setDraggingKind(null)
      if (!kind) return
      e.preventDefault()
      void addAt(kind, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
    },
    [addAt, rf, ui, clearDrop, readOnly, decorateAt],
  )

  const wrapper = useRef<HTMLDivElement>(null)
  const center = useCallback(() => {
    const r = wrapper.current?.getBoundingClientRect()
    return r && rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }, [rf])
  const addAtCenter = useCallback(
    (kind: string) => {
      const at = center()
      if (at) void addAt(kind, at)
    },
    [addAt, center],
  )
  const decorate = useCallback(
    (what: NewItem) => {
      const at = center()
      if (!at) return
      // One after another they step aside, so none hides the one before.
      const step = (history.doc.items.length % 8) * 24
      decorateAt(what, { x: at.x + step, y: at.y + step })
    },
    [center, decorateAt, history.doc.items.length],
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
      // A tree page draws no containers: a drag there only moves the card.
      if (tree) return { ...t, parent: null, verdict: { ok: true } as Verdict }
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
    [dropTargetFor, model, catalog, tree],
  )

  const onNodeDrag = useCallback<OnNodeDrag<CanvasNode>>(
    (_, node, dragged) => {
      const { along } = carry(new Set(dragged.map((n) => n.id)))
      if (along.size > 0) {
        setNodes((ns) =>
          ns.map((n) => (along.has(n.id) ? { ...n, position: along.get(n.id)! } : n)),
        )
      }
      if (isDrawing(node.id)) return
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
    [landing, model, ui, confirmDrop, clearDrop, carry, setNodes],
  )

  const onNodeDragStop = useCallback<OnNodeDrag<CanvasNode>>(
    async (_, held, all) => {
      dragging.current = false
      clearDrop()
      const moved = dropDrawn(new Set((all.length > 0 ? all : [held]).map((n) => n.id)))
      const dragged = all.filter((n) => !isDrawing(n.id))
      const node = isDrawing(held.id) ? dragged[0] : held
      if (!node) {
        reparent.current = false
        if (!moved && model) applyModel(model)
        return
      }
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
      const nested = t.parent !== oldParent
      if (nested) actions.push({ type: 'move', componentId: node.id, parentId: t.parent })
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
        label: nested ? `Move ${node.data.name}` : 'Move',
        quiet: false,
        viewId: pageId,
      })
      for (const n of group) {
        if (result.ok) ui.ack(n.id)
        else ui.forget(n.id)
      }
      if (result.ok) void qc.invalidateQueries({ queryKey: keys.view(arcId) })
      else applyModel(model)
    },
    [landing, model, applyModel, setNodes, rf, ui, qc, arcId, pageId, clearDrop, dropDrawn],
  )

  // --- connecting -----------------------------------------------------------------------------

  // The intent picker calls back into `connect`; a ref breaks the self-reference.
  type Connect = (
    fromId: string,
    toId: string,
    chosen?: string,
    /** The architecture has the connection now. */
    done?: () => void,
  ) => Promise<void>
  const connectRef = useRef<Connect>(async () => {})
  const connect = useCallback<Connect>(
    async (fromId, toId, chosen, done) => {
      const ref = `edge_${crypto.randomUUID().slice(0, 8)}`
      const result = await submitUiActions(
        [
          {
            type: 'connect',
            fromId,
            toId,
            intent: chosen ?? null,
            ref,
          },
        ],
        { label: 'Connect', quiet: true },
      )
      if (result.ok) {
        done?.()
        const id = (result.out.idMap as Record<string, string>)[ref]
        const now = filtered && id ? await redraw() : null
        if (now && !now.connections.some((c) => c.id === id)) {
          toast('Connected in the architecture', {
            description: `${page?.title ?? 'This page'} doesn't draw this connection.`,
            action: openMain,
          })
        }
        return
      }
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
            onPick: (i) => void connectRef.current(fromId, toId, i, done),
          })
          return
        }
      }
      if (result.reason !== 'conflict') toast.error(result.message)
    },
    [nameOf, filtered, redraw, page, openMain],
  )
  useEffect(() => {
    connectRef.current = connect
  }, [connect])

  const join = useCallback(
    (c: Pick<Connection, 'source' | 'target'>, done?: () => void) => {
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
          onPick: (i) => void connect(c.source, c.target, i, done),
        })
        return
      }
      void connect(c.source, c.target, verdict.intents[0], done)
    },
    [model, catalog, nameOf, connect],
  )
  const onConnect = useCallback(
    (c: Connection) => {
      // To or from something drawn: a line, not a connection.
      if (isDrawing(c.source) || isDrawing(c.target)) {
        const at = rf.screenToFlowPosition(pointer.current)
        addLine(newLine(endOn(c.source, c.sourceHandle, at), endOn(c.target, c.targetHandle, at)))
        return
      }
      join(c)
    },
    [join, rf],
  )
  /** A drawn line between two components becomes a connection; the line goes once it exists. */
  const promote = useCallback(
    (line: DrawingConnector) => {
      const ends = joinsComponents(line)
      if (!ends) return
      join({ source: ends.from, target: ends.to }, () => {
        useDrawing.getState().edit((d) => removeDrawn(d, new Set([line.id])))
        toast.success('Connected in the architecture')
      })
    },
    [join],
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
      if (isDrawing(from) || isDrawing(to)) {
        toast.error('A connection joins two components. Draw a line to point at a drawing.')
        return
      }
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
      const from = state.fromNode.id
      const to = nodeUnder(event)
      if (isDrawing(from) || (to && isDrawing(to))) {
        if (to === from) return
        const p = 'changedTouches' in event ? event.changedTouches[0] : event
        if (!p) return
        const at = rf.screenToFlowPosition({ x: p.clientX, y: p.clientY })
        // Inside a container is open space; its border has handles.
        const onto = to && !model?.padding.has(to) ? endOn(to, null, at) : { x: at.x, y: at.y }
        addLine(newLine(endOn(from, state.fromHandle?.id, at), onto))
        return
      }
      if (to && to !== from)
        onConnect({ source: from, target: to, sourceHandle: null, targetHandle: null })
    },
    [onConnect, model, rf],
  )

  // --- deleting -------------------------------------------------------------------------------

  const onBeforeDelete = useCallback<OnBeforeDelete<CanvasNode, CanvasEdge>>(
    async ({ nodes: ns, edges: es }) => {
      if (!model || readOnly) return false
      // Nesting comes from the architecture: a page may not draw everything inside a container.
      const components = display?.components ?? {}
      const ids = ns.map((n) => n.id)
      const nested = insideOf(components, ids)
      for (const id of ids) for (const d of insideOf(components, [id])) nested.add(d)
      // Only the outermost selected components: their children go with them.
      const roots = ns.filter((n) => !nested.has(n.id))
      const gone = new Set([...ids, ...nested])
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
        everywhere: filtered,
        onConfirm: () =>
          void submitUiActions(
            [
              ...edgeActions,
              ...roots.map((r): UiAction => ({
                type: 'remove',
                componentId: r.id,
                withChildren: insideOf(components, [r.id]).size > 0,
              })),
            ],
            { label: 'Delete' },
          ),
      })
      return false
    },
    [model, readOnly, display, filtered],
  )

  // --- toolbar --------------------------------------------------------------------------------

  const [tidying, setTidying] = useState(false)
  const tidy = useCallback(async () => {
    if (!model) return
    setTidying(true)
    try {
      await saveLayout(arcId, pageId, await computeAutoLayout(model))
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
  }, [model, arcId, pageId, rf])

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
      const draft = await organizeNow(arcId, pageId, frame)
      setReveal(false)
      setDraftId(draft.id)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setOrganizing(false)
    }
  }, [arcId, pageId, frame, setDraftId])
  const compare = useCallback(async () => {
    setOrganizing(true)
    try {
      const options = await compareLayouts(arcId, pageId, frame)
      setReveal(false)
      setDraftId((options.find((o) => o.option?.recommended) ?? options[0])?.id ?? null)
      if (options.length === 1) toast.info('Only one arrangement suits this page.')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setOrganizing(false)
    }
  }, [arcId, pageId, frame, setDraftId])
  const organizeWithAi = useCallback(() => {
    const target = frame === 'none' ? '' : ` so it fits a ${frameLabel(frame)}`
    askAgent({
      arcId,
      agent: 'diagram',
      text: `Organize the diagram${target} so it reads at a glance.`,
      context: { page: pageId, ...(frame === 'none' ? {} : { frame }) },
    })
    toast('The diagram agent is designing a layout', {
      description: 'Preview it from the Agent tab when it is ready.',
    })
  }, [arcId, pageId, frame])
  const hasDrawings = draw.doc.items.length > 0
  const applyLayout = useCallback(async () => {
    if (!draftId) return
    setDraftBusy(true)
    try {
      await applyDraft(arcId, draftId)
      const applied = draftId
      setDraftId(null)
      if (hasDrawings) {
        // The arrangement is saved; a problem here is no reason to say it was not.
        const clear = await clearDrawings(arcId, pageId).catch(() => null)
        if (clear) {
          setDraft({ kind: 'canvas', id: clear.id })
          toast.info('Some drawings were in the way', {
            description: 'The preview moves them clear. Apply it, or discard it to leave them.',
          })
        }
      }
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
  }, [arcId, pageId, hasDrawings, draftId, draftQ, fit, setDraft, setDraftId])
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
  }, [arcId, draftId, fit, setDraftId])
  const drawingId = drawingKey(arcId, pageId)
  useEffect(() => {
    if (!canvasDraftId || !canvasDraft) return
    for (const [key, url] of Object.entries(canvasDraft.icons)) useDrawing.getState().know(key, url)
  }, [canvasDraftId, canvasDraft])
  const canvasStep = useCallback(
    async (step: (arcId: string, draftId: string) => Promise<unknown>, done?: () => void) => {
      if (!canvasDraftId) return
      setDraftBusy(true)
      try {
        // What was drawn here moments ago is saved first: the server then sees the page moved on.
        await flushDrawing(drawingId)
        await step(arcId, canvasDraftId)
        done?.()
      } catch (error) {
        toast.error(errorMessage(error))
        void canvasDraftQ.refetch()
      } finally {
        setDraftBusy(false)
      }
    },
    [arcId, canvasDraftId, drawingId, canvasDraftQ],
  )
  const applyCanvas = useCallback(() => {
    const applied = canvasDraftId
    if (!applied) return
    void canvasStep(applyCanvasDraft, () => {
      setDraft(null)
      toast.success('Applied to the canvas', {
        action: {
          label: 'Revert',
          onClick: () =>
            void revertCanvasDraft(arcId, applied).then(
              () => toast.success('Taken back'),
              (error: unknown) => toast.error(errorMessage(error)),
            ),
        },
      })
    })
  }, [arcId, canvasDraftId, canvasStep, setDraft])
  const paint = useCallback(
    async (id: string, tone: Tone | null) => {
      // The menu acts on the whole selection when it was opened on part of it.
      const chosen = useGraphStore.getState().selection.ids
      const sizes = new Map(
        (chosen.includes(id) ? chosen : [id]).flatMap((c) => {
          const rect = model?.rects.get(c)
          return rect ? [[c, rect] as const] : []
        }),
      )
      try {
        await colourComponents(arcId, pageId, sizes, tone)
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    [arcId, pageId, model],
  )
  // Frame the preview once it is drawn.
  const previewHash = draftId
    ? draftView.data?.layoutHash
    : canvasDraft && (!changesLooks(canvasDraft) || canvasDraftView.data)
      ? `${canvasDraft.id}:${canvasDraft.updatedAt}`
      : undefined
  useEffect(() => {
    if (previewHash) fit()
  }, [previewHash, fit])

  // The drawing and the architecture keep their own history; ⌘Z takes back whichever is newer.
  const undoLast = useCallback(() => {
    const graph = useGraphStore.getState().undoStack.at(-1)?.at ?? 0
    if (lastDrawingEdit('past') > graph) useDrawing.getState().undo()
    else void undo()
  }, [])
  const redoLast = useCallback(() => {
    const graph = useGraphStore.getState().redoStack.at(-1)?.at ?? 0
    if (lastDrawingEdit('future') > graph) useDrawing.getState().redo()
    else void redo()
  }, [])
  useHotkeys('mod+z', undoLast, { enabled: !readOnly, preventDefault: true })
  useHotkeys('mod+shift+z', redoLast, { enabled: !readOnly, preventDefault: true })

  /** What a drawing can be attached to: components, not the containers around them. */
  const leaves = useMemo(
    () => new Map([...(model?.rects ?? [])].filter(([id]) => !model?.padding.has(id))),
    [model],
  )
  const exportImage = useCallback(
    (format: 'png' | 'svg') => {
      const things = thingsOf(draw.doc, model?.rects ?? new Map())
      const lines = draw.doc.connectors.map((line) => {
        const { source, target } = connectorEnds(line, things)
        const points = [source, target, ...(line.waypoints ?? [])]
        const x = Math.min(...points.map((p) => p.x))
        const y = Math.min(...points.map((p) => p.y))
        return {
          x,
          y,
          width: Math.max(...points.map((p) => p.x)) - x,
          height: Math.max(...points.map((p) => p.y)) - y,
        }
      })
      const name = `${arc.data?.slug ?? 'architecture'}${filtered ? `-${pageSlug(page)}` : ''}`
      const nodes = rf.getNodes()
      // Asked of the canvas, which knows where nested components really are.
      const boxes = nodes.length > 0 ? [rf.getNodesBounds(nodes), ...lines] : lines
      exportCanvasImage(boxes, name, format).catch(() =>
        toast.error("Couldn't export the image. Try again."),
      )
    },
    [draw.doc, model, rf, arc.data?.slug, filtered, page],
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
      if (command.type === 'preview-canvas') {
        setReveal(false)
        setDraft({ kind: 'canvas', id: command.draftId })
        void flushDrawing(drawingId).then(() =>
          qc.invalidateQueries({ queryKey: canvasDraftQuery(arcId, command.draftId).queryKey }),
        )
        return
      }
      if (command.type === 'open-page') {
        if (command.page !== pageId) {
          if (!pages.some((p) => p.id === command.page)) {
            toast.info('That page is no longer there.')
            return
          }
          if (command.itemId) queueCanvasCommand(command)
          onPage(command.page)
        } else if (command.itemId) {
          const id = command.itemId
          useGraphStore.getState().select([])
          useDrawing.getState().select([id])
          if (rf.getNode(id))
            void rf.fitView({ nodes: [{ id }], padding: '30%', maxZoom: 1.2, duration: 250 })
        }
        return
      }
      useGraphStore.getState().select([command.componentId])
      // Not on this page: the main diagram has it.
      if (filtered && !model?.rects.has(command.componentId)) {
        queueCanvasCommand(command)
        onPage(MAIN_PAGE)
        return
      }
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
  }, [
    ready,
    readOnly,
    tidy,
    rf,
    filtered,
    model,
    onPage,
    setDraftId,
    setDraft,
    pageId,
    pages,
    drawingId,
    qc,
    arcId,
  ])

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

  const nothingDrawn = draw.doc.items.length + draw.doc.connectors.length === 0
  const kind = view.data?.page?.kind ?? 'main'
  const empty = kind === 'main' ? null : EMPTY_PAGE[kind]
  return (
    <div className="flex h-full min-h-0">
      {ui.paletteOpen && !readOnly && !preview && (
        <Palette catalog={catalog} onAdd={addAtCenter} onDecorate={decorate} />
      )}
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
              onCompare={() => void compare()}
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Export as an image"
                title="Export as an image"
                disabled={model.nodes.length === 0 && nothingDrawn}
              >
                <Download className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => exportImage('png')}>PNG image</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => exportImage('svg')}>SVG image</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {draw.canDraw && (
            <ToolButton
              label="Draw a line (L)"
              onClick={() => useDrawing.getState().setTool(tool === 'line' ? 'select' : 'line')}
              icon={Spline}
              pressed={tool === 'line'}
            />
          )}
          {(!draw.visible || !nothingDrawn) && (
            <ToolButton
              label={draw.visible ? 'Show the architecture only' : 'Show the drawing too'}
              onClick={() => useDrawing.getState().setVisible(!draw.visible)}
              icon={Shapes}
              pressed={draw.visible}
            />
          )}
          {editable && !preview && !previewing && display && (
            <PageContentMenu
              arcId={arcId}
              pages={pages}
              current={page}
              graph={display}
              catalog={catalog}
              selected={selectedIds}
              onOpen={onPage}
            />
          )}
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
                <Eye /> {draftId ? 'Previewing a layout draft' : 'Previewing the canvas'}
              </Badge>
            ) : readOnly ? (
              <Badge variant="secondary">
                <Eye /> {arc.data?.archivedAt ? 'Archived · view only' : 'View only'}
              </Badge>
            ) : (
              <>
                <ToolButton
                  label="Undo (⌘Z)"
                  onClick={undoLast}
                  icon={Undo2}
                  disabled={undoCount === 0 && history.past.length === 0}
                />
                <ToolButton
                  label="Redo (⇧⌘Z)"
                  onClick={redoLast}
                  icon={Redo2}
                  disabled={redoCount === 0 && history.future.length === 0}
                />
              </>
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
          onPointerDownCapture={(e) => (adding.current = e.metaKey || e.ctrlKey)}
          onPointerMove={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
          data-testid="canvas"
        >
          {canvasDraft && (
            <CanvasDraftBanner
              draft={canvasDraft}
              busy={draftBusy || canvasDraftView.isFetching}
              editable={editable}
              onApply={applyCanvas}
              onDiscard={() => void canvasStep(discardCanvasDraft, () => setDraft(null))}
              onRefresh={() => void canvasStep(refreshCanvasDraft)}
              onClose={() => setDraft(null)}
            />
          )}
          {draftId && draftQ.data && (
            <DraftBanner
              draft={draftQ.data}
              options={draftOptions.data}
              onPick={setDraftId}
              busy={draftBusy || draftView.isFetching}
              onApply={() => void applyLayout()}
              onDiscard={() => void discardLayout()}
              onClose={() => setDraftId(null)}
            />
          )}
          {previewing && (draftQ.error ?? canvasDraftQ.error) && (
            <div className="absolute inset-x-3 top-3 z-30">
              <ErrorState
                error={draftQ.error ?? canvasDraftQ.error}
                onRetry={() => setDraft(null)}
              />
            </div>
          )}
          <ReactFlow<CanvasNode, CanvasEdge>
            connectionMode={ConnectionMode.Loose}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onPaneClick={() => useDrawing.getState().select([])}
            onNodeContextMenu={(e, node) => {
              // Zones and the board are not things to talk about; previews have nothing to act on.
              if (previewing || preview || !mentionOf(arcId, pageId, node.id)) return
              if (!canAsk && (!editable || isDrawing(node.id))) return
              e.preventDefault()
              setMenu({ id: node.id, x: e.clientX, y: e.clientY })
            }}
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
            <DrawingLines
              doc={draw.doc}
              editable={draw.canDraw}
              guides={draw.guides}
              diff={draw.diff}
            />
          </ReactFlow>
          <CanvasMenu
            target={menu}
            tone={menu && model.nodes.find((n) => n.id === menu.id)?.data.tone}
            onClose={() => setMenu(null)}
            onMention={
              canAsk
                ? (id) => {
                    const mention = mentionOf(arcId, pageId, id)
                    if (mention) mentionInChat(arcId, mention)
                  }
                : undefined
            }
            onTone={
              editable && menu && !isDrawing(menu.id)
                ? (id, tone) => void paint(id, tone)
                : undefined
            }
          />
          <PageLegend edges={model.edges} drawn={draw.doc.connectors.length > 0} />
          {draw.canDraw && <DrawingToolbar leaves={leaves} onPromote={promote} />}
          {model.nodes.length === 0 && nothingDrawn && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <EmptyState
                icon={Blocks}
                title={
                  empty?.title ??
                  (readOnly ? 'This architecture is empty' : 'Start your architecture')
                }
                description={
                  empty?.description ??
                  (readOnly ? undefined : 'Drag a component from the palette onto the canvas.')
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

const pageSlug = (page: PageOut | undefined) =>
  (page?.title ?? 'page').toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** What dashes, numbers and drawn lines mean; nothing where none is on the page. */
function PageLegend({ edges, drawn }: { edges: CanvasEdge[]; drawn: boolean }) {
  const derived = edges.some((e) => e.data?.derived)
  const steps = edges.some((e) => e.data?.step != null)
  if (!derived && !steps && !drawn) return null
  return (
    <div
      data-testid="page-legend"
      className="bg-surface/95 text-ink-2 text-2xs pointer-events-none absolute bottom-3 left-3 z-10 flex flex-col gap-1 rounded-md border px-2.5 py-1.5"
    >
      {steps && (
        <span className="flex items-center gap-2">
          <span className="grid size-4 place-items-center rounded-full border">1</span>
          Order of the request
        </span>
      )}
      {derived && (
        <span className="flex items-center gap-2">
          <span className="w-4 border-t-[1.5px] border-dashed border-current" />
          Worked out from the architecture, not editable
        </span>
      )}
      {drawn && (
        <span className="flex items-center gap-2">
          <span className="w-4 border-t-[1.5px] border-(--blue-solid)" />
          Drawn line, not a connection
        </span>
      )}
    </div>
  )
}

function ToolButton({
  label,
  text,
  icon: Icon,
  onClick,
  disabled,
  pressed,
}: {
  label: string
  text?: string
  icon: React.ComponentType<{ className?: string }>
  onClick: () => void
  disabled?: boolean
  pressed?: boolean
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
          aria-pressed={pressed}
          className={pressed ? 'bg-muted' : undefined}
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

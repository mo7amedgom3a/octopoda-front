/**
 * The drawing on the studio canvas: loads and saves it, turns its items into canvas nodes, and
 * keeps its keyboard shortcuts and drags apart from the architecture's.
 */
import { useReactFlow } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { toast } from 'sonner'

import { autosaveDrawings } from '@/services/layout.service'
import type { ViewDrawingOut } from '@/shared/api/sdk'

import type { Rect } from '../collisions'
import {
  add,
  createItem,
  type Drawing,
  EMPTY,
  group,
  isDrawing,
  itemRect,
  moveItems,
  type NewItem,
  nudge,
  remove,
  reorder,
  ungroup,
  withGroups,
} from './document'
import { drawingNodes } from './flow'
import { type Guides, snap } from './geometry'
import type { DrawingPreview } from './preview'
import { drawingKey, setComponentRects, useDrawing, useOpenDrawing } from './store'

type Point = { x: number; y: number }
const NO_RECTS: ReadonlyMap<string, Rect> = new Map()
const SNAP_PX = 6
const FULL = 'This page has as many drawings as it can hold.'

export function useDrawingLayer({
  arcId,
  pageId,
  loaded,
  components = NO_RECTS,
  editable,
  preview = null,
}: {
  arcId: string
  pageId: string
  /** The drawing of the page as the server sent it; `undefined` until the view arrives. */
  loaded: ViewDrawingOut | null | undefined
  components: ReadonlyMap<string, Rect> | undefined
  editable: boolean
  /** A drawing the agent prepared: shown instead, and nothing can be edited. */
  preview?: DrawingPreview | null
}) {
  const rf = useReactFlow()
  const key = drawingKey(arcId, pageId)
  const page = useOpenDrawing()
  const visible = useDrawing((s) => s.visible)
  const selection = useDrawing((s) => s.selection)
  const clipboard = useDrawing((s) => Boolean(s.clipboard))
  const [guides, setGuides] = useState<Guides | null>(null)
  const doc: Drawing = preview ? preview.doc : visible ? page.doc : EMPTY
  const canDraw = editable && visible && !preview

  useEffect(() => useDrawing.getState().open(key), [key])
  useEffect(() => {
    if (loaded === undefined) return
    useDrawing.getState().receive(key, loaded ?? { revision: 0, ...EMPTY }, loaded?.icons)
  }, [key, loaded])
  useEffect(() => setComponentRects(components), [components])
  useEffect(() => (editable ? autosaveDrawings() : undefined), [editable])

  const diff = preview?.diff
  const nodes = useMemo(
    () => drawingNodes(doc, components, canDraw, diff),
    [doc, components, canDraw, diff],
  )

  // --- adding ----------------------------------------------------------------------------------

  const addAt = useCallback((what: NewItem, center: Point) => {
    const store = useDrawing.getState()
    if (!store.visible) store.setVisible(true)
    const item = createItem(what, center)
    if (!store.edit((d) => add(d, { items: [item], connectors: [] }))) {
      toast.error(FULL)
      return
    }
    if (what.type === 'icon') store.used(what.icon)
    store.select([item.id])
    if (what.type === 'text') store.setEditing(item.id)
  }, [])

  // --- dragging --------------------------------------------------------------------------------

  const live = useCallback((id: string) => rf.getInternalNode(id)?.internals.positionAbsolute, [rf])

  /** One dragged item lines up with what is around it, or with the grid. */
  const snapTo = useCallback(
    (id: string, at: Point): Point => {
      const item = doc.items.find((i) => i.id === id)
      if (!item) return at
      const others: Rect[] = [...components.values()]
      for (const other of doc.items) {
        if (other.id !== id && (!other.group || other.group !== item.group))
          others.push(itemRect(other, components))
      }
      const box = { ...at, width: item.width, height: item.height }
      const to = snap(box, others, SNAP_PX / rf.getZoom())
      setGuides(to.guides.x === null && to.guides.y === null ? null : to.guides)
      return { x: to.x, y: to.y }
    },
    [doc, components, rf],
  )

  /**
   * Where a drag takes the drawing: `along` moves with it without being dragged (attached to a
   * dragged component, or in a dragged group); `spots` is what the drawing should remember.
   */
  const carry = useCallback(
    (dragged: ReadonlySet<string>) => {
      const along = new Map<string, Point>()
      const spots = new Map<string, Point>()
      const shifts = new Map<string, Point>()
      const hostAt = (id: string): Point | null => {
        const was = components.get(id)
        const now = was && live(id)
        if (!now || (Math.abs(now.x - was.x) < 0.5 && Math.abs(now.y - was.y) < 0.5)) return null
        return now
      }
      for (const item of doc.items) {
        const host = item.anchor && hostAt(item.anchor.component)
        if (host) {
          along.set(item.id, { x: host.x + item.anchor!.dx, y: host.y + item.anchor!.dy })
          continue
        }
        const now = dragged.has(item.id) ? live(item.id) : undefined
        if (!now) continue
        spots.set(item.id, now)
        const was = itemRect(item, components)
        if (item.group) shifts.set(item.group, { x: now.x - was.x, y: now.y - was.y })
      }
      for (const item of doc.items) {
        const by = item.group ? shifts.get(item.group) : undefined
        if (!by || item.locked || along.has(item.id) || spots.has(item.id)) continue
        const was = itemRect(item, components)
        const at = { x: was.x + by.x, y: was.y + by.y }
        along.set(item.id, at)
        spots.set(item.id, at)
      }
      return { along, spots }
    },
    [doc, components, live],
  )

  /** A drag ended: remember where the items are now. False when none moved. */
  const drop = useCallback(
    (dragged: ReadonlySet<string>): boolean => {
      setGuides(null)
      const { spots } = carry(dragged)
      const moved = doc.items.some((item) => {
        const at = spots.get(item.id)
        const was = itemRect(item, components)
        return at && (Math.round(at.x) !== was.x || Math.round(at.y) !== was.y)
      })
      if (moved) useDrawing.getState().edit((d) => moveItems(d, spots, components))
      return moved
    },
    [carry, doc, components],
  )

  // --- selecting -------------------------------------------------------------------------------

  /** Clicks and marquees on items. A group comes and goes as one; lines stay only with `more`. */
  const selectItems = useCallback(
    (changes: { id: string; selected: boolean }[], more: boolean) => {
      const store = useDrawing.getState()
      const off = new Set(
        withGroups(
          doc,
          changes.filter((c) => !c.selected).map((c) => c.id),
        ),
      )
      const kept = store.selection.filter(
        (id) => !off.has(id) && (more || doc.items.some((i) => i.id === id)),
      )
      store.select([
        ...kept,
        ...changes.filter((c) => c.selected && isDrawing(c.id)).map((c) => c.id),
      ])
    },
    [doc],
  )

  // --- keyboard --------------------------------------------------------------------------------

  const some = canDraw && selection.length > 0
  const chosen = () => new Set(useDrawing.getState().selection)
  const edit = (change: (d: Drawing, ids: ReadonlySet<string>) => Drawing) =>
    useDrawing.getState().edit((d) => change(d, chosen()))
  const on = { enabled: some, preventDefault: true }
  useHotkeys('backspace, delete', () => void edit(remove), on)
  useHotkeys('mod+c', () => useDrawing.getState().copy(), on)
  useHotkeys(
    'mod+x',
    () => {
      useDrawing.getState().copy()
      edit(remove)
    },
    on,
  )
  useHotkeys(
    'mod+v',
    () => {
      if (!useDrawing.getState().paste()) toast.error(FULL)
    },
    { enabled: canDraw && clipboard, preventDefault: true },
  )
  useHotkeys(
    'mod+d',
    () => {
      if (!useDrawing.getState().duplicate()) toast.error(FULL)
    },
    on,
  )
  useHotkeys('mod+g', () => void edit(group), on)
  useHotkeys('mod+shift+g', () => void edit(ungroup), on)
  // Brackets move around between keyboard layouts: go by the character, not the key.
  const typed = { ...on, useKey: true }
  useHotkeys(']', () => void edit((d, ids) => reorder(d, ids, 'front')), typed)
  useHotkeys('[', () => void edit((d, ids) => reorder(d, ids, 'back')), typed)
  useHotkeys(
    ['up', 'down', 'left', 'right'].flatMap((k) => [k, `shift+${k}`]),
    (e) => {
      const step = e.shiftKey ? 10 : 1
      const by = {
        ArrowUp: { x: 0, y: -step },
        ArrowDown: { x: 0, y: step },
        ArrowLeft: { x: -step, y: 0 },
        ArrowRight: { x: step, y: 0 },
      }[e.key]
      if (by) edit((d, ids) => nudge(d, ids, by, components))
    },
    on,
  )
  useHotkeys('escape', () => useDrawing.getState().select([]), on)
  useHotkeys(
    'enter',
    () => {
      const [id, more] = useDrawing.getState().selection
      if (id && !more) useDrawing.getState().setEditing(id)
    },
    on,
  )
  useHotkeys('l', () => useDrawing.getState().setTool('line'), { enabled: canDraw })

  return {
    doc,
    nodes,
    diff,
    guides,
    canDraw,
    visible,
    selection,
    addAt,
    snapTo,
    carry,
    drop,
    selectItems,
  }
}

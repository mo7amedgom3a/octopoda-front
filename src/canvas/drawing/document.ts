/**
 * The drawing of a canvas page: icons, text, shapes and lines people add on top of the
 * architecture. Pure functions over an immutable document. A drawing is a picture: nothing here
 * reads or writes the graph, and a line between two components is not a connection.
 */
import type {
  ConnectorEnd,
  DrawingConnector,
  DrawingItem,
  ItemStyle,
  LineStyle,
  Routing,
  ShapeKind,
  Tone,
} from '@/shared/api/sdk'

import { type Rect, type Side, sidesFor } from '../collisions'

export type {
  ConnectorEnd,
  DrawingConnector,
  DrawingItem,
  ItemStyle,
  LineStyle,
  Routing,
  ShapeKind,
  Tone,
}

export interface Drawing {
  items: readonly DrawingItem[]
  connectors: readonly DrawingConnector[]
}

export type Rects = ReadonlyMap<string, Rect>
type Point = { x: number; y: number }

export const EMPTY: Drawing = { items: [], connectors: [] }

/** The server's caps (`app/shared/drawing.py`); the studio stops before a save would fail. */
export const MAX_ITEMS = 500
export const MAX_CONNECTORS = 1_000
export const MAX_TEXT = 4_000
export const MAX_LABEL = 160
export const MAX_WAYPOINTS = 50

/** Drawing elements share the canvas with components (`cmp_…`) and connections (`edg_…`). */
const PREFIX = 'pres_'
export const isDrawing = (id: string) => id.startsWith(PREFIX)
export const newId = () => `${PREFIX}${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`

export const styleOf = (item: Pick<DrawingItem, 'style'>): Required<ItemStyle> => ({
  fill: 'none',
  stroke: 'neutral',
  text: 'neutral',
  line: 'solid',
  fontSize: 14,
  bold: false,
  align: 'center',
  ...item.style,
})

// --- new elements ------------------------------------------------------------------------------

export type NewItem =
  { type: 'icon'; icon: string } | { type: 'text' } | { type: 'shape'; shape: ShapeKind }

const SIZE: Record<ShapeKind | 'icon' | 'text', { width: number; height: number }> = {
  icon: { width: 48, height: 48 },
  text: { width: 160, height: 32 },
  rectangle: { width: 160, height: 80 },
  rounded: { width: 160, height: 80 },
  ellipse: { width: 140, height: 90 },
  diamond: { width: 130, height: 100 },
  note: { width: 170, height: 100 },
}

/** A new item with its centre at `center`. */
export function createItem(what: NewItem, center: Point): DrawingItem {
  const size = SIZE[what.type === 'shape' ? what.shape : what.type]
  return {
    id: newId(),
    type: what.type,
    x: Math.round(center.x - size.width / 2),
    y: Math.round(center.y - size.height / 2),
    ...size,
    ...(what.type === 'icon' ? { icon: what.icon } : {}),
    ...(what.type === 'shape' ? { shape: what.shape } : {}),
    ...(what.type === 'text' ? { text: 'Text' } : {}),
    ...(what.type === 'shape' && what.shape === 'note'
      ? { style: { fill: 'amber' as const } }
      : {}),
  }
}

// --- geometry ----------------------------------------------------------------------------------

/** Where an item is drawn: an anchored one follows its component while the page draws it. */
export function itemRect(item: DrawingItem, components: Rects): Rect {
  const host = item.anchor ? components.get(item.anchor.component) : undefined
  return {
    x: host ? host.x + item.anchor!.dx : item.x,
    y: host ? host.y + item.anchor!.dy : item.y,
    width: item.width,
    height: item.height,
  }
}

export function sidePoint(rect: Rect, side: Side): Point {
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  if (side === 'left') return { x: rect.x, y: cy }
  if (side === 'right') return { x: rect.x + rect.width, y: cy }
  if (side === 'top') return { x: cx, y: rect.y }
  return { x: cx, y: rect.y + rect.height }
}

/** Everything a line can be attached to, where it is drawn: components and items by id. */
export function thingsOf(doc: Drawing, components: Rects): Rects {
  const out = new Map(components)
  for (const item of doc.items) out.set(item.id, itemRect(item, components))
  return out
}

export interface DrawnEnd extends Point {
  side: Side
}

/** Both ends of a line as drawn now. An end without a side takes the one facing the other end. */
export function connectorEnds(
  line: Pick<DrawingConnector, 'source' | 'target' | 'waypoints'>,
  things: Rects,
): { source: DrawnEnd; target: DrawnEnd } {
  const spot = (p: Point): Rect => ({ x: p.x, y: p.y, width: 0, height: 0 })
  const box = (end: ConnectorEnd) => things.get(end.item ?? end.component ?? '') ?? spot(end)
  const from = box(line.source)
  const to = box(line.target)
  const first = line.waypoints?.[0]
  const last = line.waypoints?.at(-1)
  const out = line.source.side ?? sidesFor(from, first ? spot(first) : to).source
  const into = line.target.side ?? sidesFor(last ? spot(last) : from, to).target
  return {
    source: { ...sidePoint(from, out), side: out },
    target: { ...sidePoint(to, into), side: into },
  }
}

/** Remember where everything is drawn, so an end or an anchor stays put when its component goes. */
export function settle(doc: Drawing, components: Rects): Drawing {
  const things = thingsOf(doc, components)
  const items = doc.items.map((item) => {
    const { x, y } = things.get(item.id)!
    return x === item.x && y === item.y ? item : { ...item, x, y }
  })
  const connectors = doc.connectors.map((line) => {
    const { source, target } = connectorEnds(line, things)
    const at = (end: ConnectorEnd, drawn: DrawnEnd) =>
      end.x === drawn.x && end.y === drawn.y ? end : { ...end, x: drawn.x, y: drawn.y }
    const next = { source: at(line.source, source), target: at(line.target, target) }
    return next.source === line.source && next.target === line.target ? line : { ...line, ...next }
  })
  return { items, connectors }
}

// --- edits -------------------------------------------------------------------------------------

export const updateItems = (
  doc: Drawing,
  ids: ReadonlySet<string>,
  change: (item: DrawingItem) => DrawingItem,
): Drawing => ({ ...doc, items: doc.items.map((i) => (ids.has(i.id) ? change(i) : i)) })

export const updateConnectors = (
  doc: Drawing,
  ids: ReadonlySet<string>,
  change: (line: DrawingConnector) => DrawingConnector,
): Drawing => ({
  ...doc,
  connectors: doc.connectors.map((c) => (ids.has(c.id) ? change(c) : c)),
})

export const styleItems = (doc: Drawing, ids: ReadonlySet<string>, style: ItemStyle) =>
  updateItems(doc, ids, (i) => ({ ...i, style: { ...i.style, ...style } }))

/** Tie an item to a component: it follows it from where it is now. `null` lets go. */
export const anchorTo = (
  doc: Drawing,
  ids: ReadonlySet<string>,
  component: string | null,
  components: Rects,
): Drawing =>
  updateItems(doc, ids, (item) => {
    const { x, y } = itemRect(item, components)
    const host = component ? components.get(component) : undefined
    return {
      ...item,
      x,
      y,
      anchor: host ? { component: component!, dx: x - host.x, dy: y - host.y } : null,
    }
  })

/** Move an item to an absolute spot (an anchored one keeps following its component from there). */
export function placeItem(item: DrawingItem, at: Point, components: Rects): DrawingItem {
  const x = Math.round(at.x)
  const y = Math.round(at.y)
  const host = item.anchor ? components.get(item.anchor.component) : undefined
  return {
    ...item,
    x,
    y,
    ...(host ? { anchor: { ...item.anchor!, dx: x - host.x, dy: y - host.y } } : {}),
  }
}

const shift = <T extends Point>(p: T, by: Point): T => ({ ...p, x: p.x + by.x, y: p.y + by.y })

/** Items to new absolute spots. Bends move with a line when both things it joins moved. */
export function moveItems(
  doc: Drawing,
  spots: ReadonlyMap<string, Point>,
  components: Rects,
): Drawing {
  const by = new Map<string, Point>()
  const items = doc.items.map((item) => {
    const at = spots.get(item.id)
    if (!at) return item
    const was = itemRect(item, components)
    by.set(item.id, { x: Math.round(at.x) - was.x, y: Math.round(at.y) - was.y })
    return placeItem(item, at, components)
  })
  const connectors = doc.connectors.map((line) => {
    const d = line.source.item ? by.get(line.source.item) : undefined
    if (!d || !line.target.item || !by.has(line.target.item) || !line.waypoints?.length) return line
    return { ...line, waypoints: line.waypoints.map((p) => shift(p, d)) }
  })
  return { items, connectors }
}

/** Nudge the selection: items, and lines that are free at both ends. */
export function nudge(
  doc: Drawing,
  ids: ReadonlySet<string>,
  by: Point,
  components: Rects,
): Drawing {
  const spots = new Map(
    doc.items
      .filter((i) => ids.has(i.id) && !i.locked)
      .map((i) => [i.id, shift(itemRect(i, components), by)]),
  )
  const free = (end: ConnectorEnd) => !end.item && !end.component
  return updateConnectors(moveItems(doc, spots, components), ids, (line) =>
    free(line.source) && free(line.target)
      ? {
          ...line,
          source: shift(line.source, by),
          target: shift(line.target, by),
          waypoints: line.waypoints?.map((p) => shift(p, by)),
        }
      : line,
  )
}

/** Delete elements. Lines attached to a deleted item go with it; locked items stay. */
export function remove(doc: Drawing, ids: ReadonlySet<string>): Drawing {
  const items = doc.items.filter((i) => !ids.has(i.id) || i.locked)
  const left = new Set(items.map((i) => i.id))
  const attached = (end: ConnectorEnd) => !end.item || left.has(end.item)
  return {
    items,
    connectors: doc.connectors.filter(
      (c) => !ids.has(c.id) && attached(c.source) && attached(c.target),
    ),
  }
}

/** Every member of a group the selection touches: a group is selected and moved as one. */
export function withGroups(doc: Drawing, ids: Iterable<string>): string[] {
  const out = new Set(ids)
  const groups = new Set(doc.items.filter((i) => out.has(i.id) && i.group).map((i) => i.group))
  for (const i of doc.items) if (i.group && groups.has(i.group)) out.add(i.id)
  return [...out]
}

export const group = (doc: Drawing, ids: ReadonlySet<string>) => {
  const id = newId()
  return updateItems(doc, ids, (i) => ({ ...i, group: id }))
}
export const ungroup = (doc: Drawing, ids: ReadonlySet<string>) =>
  updateItems(doc, ids, (i) => ({ ...i, group: null }))

/** To the front of the drawing, or behind everything, the architecture included. */
export function reorder(doc: Drawing, ids: ReadonlySet<string>, to: 'front' | 'back'): Drawing {
  const all = [...doc.items, ...doc.connectors].map((e) => e.z ?? 0)
  const z = to === 'front' ? Math.max(0, ...all) + 1 : Math.min(0, ...all) - 1
  const clamped = Math.max(-10_000, Math.min(10_000, z))
  return updateConnectors(
    updateItems(doc, ids, (i) => ({ ...i, z: clamped })),
    ids,
    (c) => ({ ...c, z: clamped }),
  )
}

export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'

export function align(
  doc: Drawing,
  ids: ReadonlySet<string>,
  to: Alignment,
  components: Rects,
): Drawing {
  const chosen = doc.items.filter((i) => ids.has(i.id) && !i.locked)
  if (chosen.length < 2) return doc
  const rects = chosen.map((i) => itemRect(i, components))
  const left = Math.min(...rects.map((r) => r.x))
  const right = Math.max(...rects.map((r) => r.x + r.width))
  const top = Math.min(...rects.map((r) => r.y))
  const bottom = Math.max(...rects.map((r) => r.y + r.height))
  const spots = new Map(
    chosen.map((item, n) => {
      const r = rects[n]!
      const at = {
        left: { x: left, y: r.y },
        center: { x: (left + right - r.width) / 2, y: r.y },
        right: { x: right - r.width, y: r.y },
        top: { x: r.x, y: top },
        middle: { x: r.x, y: (top + bottom - r.height) / 2 },
        bottom: { x: r.x, y: bottom - r.height },
      }[to]
      return [item.id, at] as const
    }),
  )
  return moveItems(doc, spots, components)
}

/** Equal gaps between three or more items; the outer two stay. */
export function distribute(
  doc: Drawing,
  ids: ReadonlySet<string>,
  axis: 'x' | 'y',
  components: Rects,
): Drawing {
  const size = axis === 'x' ? 'width' : 'height'
  const row = doc.items
    .filter((i) => ids.has(i.id) && !i.locked)
    .map((i) => ({ id: i.id, rect: itemRect(i, components) }))
    .sort((a, b) => a.rect[axis] - b.rect[axis])
  if (row.length < 3) return doc
  const first = row[0]!.rect
  const last = row.at(-1)!.rect
  const used = row.reduce((sum, i) => sum + i.rect[size], 0)
  const gap = (last[axis] + last[size] - first[axis] - used) / (row.length - 1)
  let at = first[axis]
  const spots = new Map<string, Point>()
  for (const { id, rect } of row) {
    spots.set(id, { x: rect.x, y: rect.y, [axis]: at })
    at += rect[size] + gap
  }
  return moveItems(doc, spots, components)
}

// --- clipboard ---------------------------------------------------------------------------------

/** The selected elements on their own. A line's end loses an item that is not copied with it. */
export function copyOf(doc: Drawing, ids: ReadonlySet<string>, components: Rects): Drawing {
  const now = settle(doc, components)
  const items = now.items.filter((i) => ids.has(i.id)).map((i) => ({ ...i, anchor: null }))
  const kept = new Set(items.map((i) => i.id))
  const cut = (end: ConnectorEnd): ConnectorEnd =>
    end.item && kept.has(end.item) ? end : { x: end.x, y: end.y }
  const between = (c: DrawingConnector) =>
    Boolean(c.source.item && c.target.item && kept.has(c.source.item) && kept.has(c.target.item))
  return {
    items,
    connectors: now.connectors
      .filter((c) => ids.has(c.id) || between(c))
      .map((c) => ({ ...c, source: cut(c.source), target: cut(c.target) })),
  }
}

/** `clip` with new ids, moved by `by`, ready to add to a document. */
export function pasted(clip: Drawing, by: Point): Drawing {
  const ids = new Map<string, string>()
  const fresh = (id: string) => {
    if (!ids.has(id)) ids.set(id, newId())
    return ids.get(id)!
  }
  const end = (e: ConnectorEnd): ConnectorEnd => ({
    ...shift(e, by),
    ...(e.item ? { item: fresh(e.item) } : {}),
  })
  return {
    items: clip.items.map((i) => ({
      ...shift(i, by),
      id: fresh(i.id),
      locked: false,
      group: i.group ? fresh(i.group) : null,
    })),
    connectors: clip.connectors.map((c) => ({
      ...c,
      id: fresh(c.id),
      source: end(c.source),
      target: end(c.target),
      waypoints: c.waypoints?.map((p) => shift(p, by)),
    })),
  }
}

export const add = (doc: Drawing, more: Drawing): Drawing => ({
  items: [...doc.items, ...more.items],
  connectors: [...doc.connectors, ...more.connectors],
})

export const fitsCaps = (doc: Drawing) =>
  doc.items.length <= MAX_ITEMS && doc.connectors.length <= MAX_CONNECTORS

// --- two people at once ------------------------------------------------------------------------

/**
 * Someone saved while we were drawing: what we touched since `base` stays ours, everything else is
 * theirs. A line that lost an item it was attached to keeps its place as a free end.
 */
export function merge(base: Drawing, mine: Drawing, theirs: Drawing): Drawing {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const pick = <T extends { id: string }>(
    b: readonly T[],
    m: readonly T[],
    t: readonly T[],
  ): T[] => {
    const was = new Map(b.map((e) => [e.id, e]))
    const ours = new Map(m.map((e) => [e.id, e]))
    const out: T[] = []
    for (const e of t) {
      const own = ours.get(e.id)
      const before = was.get(e.id)
      if (!own && before) continue // we deleted it
      out.push(own && !same(own, before) ? own : e)
    }
    const there = new Set(t.map((e) => e.id))
    // New here, or changed here while they deleted it.
    for (const e of m) if (!there.has(e.id) && !same(e, was.get(e.id))) out.push(e)
    return out
  }
  const items = pick(base.items, mine.items, theirs.items)
  const left = new Set(items.map((i) => i.id))
  const end = (e: ConnectorEnd): ConnectorEnd =>
    e.item && !left.has(e.item) ? { x: e.x, y: e.y } : e
  return {
    items,
    connectors: pick(base.connectors, mine.connectors, theirs.connectors).map((c) => ({
      ...c,
      source: end(c.source),
      target: end(c.target),
    })),
  }
}

/** How drawn lines run, what they attach to, and where a dragged item snaps. Pure. */
import { getBezierPath, getSmoothStepPath, Position } from '@xyflow/react'

import { type Rect, type Side, SIDES } from '../collisions'
import {
  type ConnectorEnd,
  type DrawingConnector,
  type DrawnEnd,
  connectorEnds,
  isDrawing,
  sidePoint,
} from './document'
import { route } from '../routing'

type Point = { x: number; y: number }

const POSITION: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}
const OUT: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
}
const CORNER = 10

export interface LinePath {
  d: string
  label: Point
  /** Where each arrow points, in degrees. */
  startAngle: number
  endAngle: number
}

const angle = (from: Point, to: Point) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
/** An arrow going into the thing on its `side`. */
const into = (side: Side) => angle(OUT[side], { x: 0, y: 0 })
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const horizontal = (side: Side) => side === 'left' || side === 'right'

/** Halfway along a run of straight pieces. */
export function halfway(points: Point[]): Point {
  const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
  let left = points.slice(1).reduce((sum, p, i) => sum + length(points[i]!, p), 0) / 2
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const l = length(a, b)
    if (l >= left && l > 0)
      return { x: a.x + ((b.x - a.x) * left) / l, y: a.y + ((b.y - a.y) * left) / l }
    left -= l
  }
  return points[0]!
}

/** Straight pieces with rounded corners. */
export function rounded(points: Point[]): string {
  let d = `M ${points[0]!.x} ${points[0]!.y}`
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!]
    const ab = Math.hypot(b.x - a.x, b.y - a.y)
    const bc = Math.hypot(c.x - b.x, c.y - b.y)
    const r = Math.min(CORNER, ab / 2, bc / 2)
    if (r < 0.5) continue
    d += ` L ${b.x + ((a.x - b.x) * r) / ab} ${b.y + ((a.y - b.y) * r) / ab}`
    d += ` Q ${b.x} ${b.y} ${b.x + ((c.x - b.x) * r) / bc} ${b.y + ((c.y - b.y) * r) / bc}`
  }
  const end = points.at(-1)!
  return `${d} L ${end.x} ${end.y}`
}

/** Right-angled pieces from one end to the other through every bend. */
function elbows(source: DrawnEnd, bends: readonly Point[], target: DrawnEnd): Point[] {
  const stops: Point[] = [source, ...bends, target]
  const out: Point[] = [source]
  let across = horizontal(source.side)
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1]!
    const to = stops[i]!
    // The last piece arrives square to the side it ends on.
    const first = i === stops.length - 1 ? !horizontal(target.side) : across
    if (Math.abs(from.x - to.x) > 1 && Math.abs(from.y - to.y) > 1) {
      out.push(first ? { x: to.x, y: from.y } : { x: from.x, y: to.y })
      across = !first
    }
    out.push(to)
  }
  return out
}

/** What a line keeps off: cards and drawn items by id, and the titles of containers. */
export interface Blocks {
  cards: readonly { id: string; rect: Rect }[]
  titles: readonly Rect[]
}

export interface Laid {
  source: DrawnEnd
  target: DrawnEnd
  /** Every point of the way, when it was worked out. */
  way?: Point[]
}

const within = (a: Rect, b: Rect) =>
  a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height

/**
 * Where a line runs now. An elbow line nobody bent, between two things, goes around what is between
 * them as a connection does; a side or a bend a person chose is kept.
 */
export function layLine(
  line: DrawingConnector,
  rects: ReadonlyMap<string, Rect>,
  { cards, titles }: Blocks,
): Laid {
  const ends = connectorEnds(line, rects)
  const [a, b] = [
    line.source.item ?? line.source.component,
    line.target.item ?? line.target.component,
  ]
  const [from, to] = [rects.get(a ?? ''), rects.get(b ?? '')]
  const chosen = line.source.side || line.target.side || line.waypoints?.length
  if (chosen || (line.routing ?? 'elbow') !== 'elbow' || !from || !to || a === b) return ends
  if (within(from, to) || within(to, from)) return ends
  const between = cards.filter(
    ({ id, rect }) =>
      id !== a && id !== b && ![from, to].some((end) => within(rect, end) || within(end, rect)),
  )
  const found = route(
    from,
    to,
    between.map((c) => c.rect),
    titles,
  )
  return {
    source: { ...sidePoint(from, found.source), side: found.source },
    target: { ...sidePoint(to, found.target), side: found.target },
    way: found.points.map(([x, y]) => ({ x, y })),
  }
}

export function linePath(
  line: Pick<DrawingConnector, 'routing' | 'waypoints'>,
  source: DrawnEnd,
  target: DrawnEnd,
  way?: Point[],
): LinePath {
  const bends = line.waypoints ?? []
  const routing = line.routing ?? 'elbow'
  if (routing === 'straight') {
    const points = [source, ...bends, target]
    return {
      d: `M ${points.map((p) => `${p.x} ${p.y}`).join(' L ')}`,
      label: halfway(points),
      startAngle: angle(points[1]!, source),
      endAngle: angle(points.at(-2)!, target),
    }
  }
  const facing = { startAngle: into(source.side), endAngle: into(target.side) }
  if (way && way.length > 1) return { d: rounded(way), label: halfway(way), ...facing }
  if (bends.length === 0) {
    const ends = {
      sourceX: source.x,
      sourceY: source.y,
      sourcePosition: POSITION[source.side],
      targetX: target.x,
      targetY: target.y,
      targetPosition: POSITION[target.side],
    }
    const [d, x, y] =
      routing === 'curved'
        ? getBezierPath(ends)
        : getSmoothStepPath({ ...ends, borderRadius: CORNER })
    return { d, label: { x, y }, ...facing }
  }
  if (routing === 'elbow') {
    const points = elbows(source, bends, target)
    return {
      d: rounded(points),
      label: halfway(points),
      startAngle: angle(points[1]!, source),
      endAngle: angle(points.at(-2)!, target),
    }
  }
  // A smooth curve through every bend (Catmull–Rom as Béziers).
  const points = [source, ...bends, target]
  let d = `M ${source.x} ${source.y}`
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [
      points[Math.max(0, i - 1)]!,
      points[i]!,
      points[i + 1]!,
      points[Math.min(points.length - 1, i + 2)]!,
    ]
    d += ` C ${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6} ${p2.x} ${p2.y}`
  }
  return {
    d,
    label: halfway(points),
    startAngle: angle(points[1]!, source),
    endAngle: angle(points.at(-2)!, target),
  }
}

/** Where a new bend can be pulled out: the middle of every piece between two bends. */
export const newBends = (
  line: Pick<DrawingConnector, 'waypoints'>,
  source: Point,
  target: Point,
  label: Point,
): Point[] => {
  if (!line.waypoints?.length) return [label]
  const points = [source, ...line.waypoints, target]
  return points.slice(1).map((p, i) => mid(points[i]!, p))
}

// --- attaching ---------------------------------------------------------------------------------

/** Something on the canvas a line can end on, from the bottom of the drawing to the top. */
export interface Thing {
  id: string
  rect: Rect
  /** A container, or a shape behind the architecture: only its border catches a line. */
  frame: boolean
}

const REACH = 6
const BORDER = 10
const SNAP_SIDE = 14

const grow = (r: Rect, by: number): Rect => ({
  x: r.x - by,
  y: r.y - by,
  width: r.width + 2 * by,
  height: r.height + 2 * by,
})
const holds = (r: Rect, p: Point) =>
  r.width >= 0 &&
  r.height >= 0 &&
  p.x >= r.x &&
  p.x <= r.x + r.width &&
  p.y >= r.y &&
  p.y <= r.y + r.height

/** The end of a line dropped at `p`: on the topmost thing there, or free. */
export function endAt(p: Point, things: readonly Thing[]): ConnectorEnd {
  const at = { x: Math.round(p.x), y: Math.round(p.y) }
  const hit =
    things.findLast((t) => !t.frame && holds(grow(t.rect, REACH), p)) ??
    things.findLast(
      (t) => t.frame && holds(grow(t.rect, REACH), p) && !holds(grow(t.rect, -BORDER), p),
    )
  if (!hit) return at
  const side = SIDES.find((s) => {
    const q = sidePoint(hit.rect, s)
    return Math.hypot(q.x - p.x, q.y - p.y) <= SNAP_SIDE
  })
  return {
    ...at,
    ...(isDrawing(hit.id) ? { item: hit.id } : { component: hit.id }),
    ...(side ? { side } : {}),
  }
}

/** The component an item belongs to when it is attached: the one it covers, or the closest. */
export function nearestComponent(
  rect: Rect,
  components: Iterable<[string, Rect]>,
  within = 160,
): string | null {
  let best: { id: string; gap: number } | null = null
  const c = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  for (const [id, r] of components) {
    const dx = Math.max(r.x - c.x, 0, c.x - (r.x + r.width))
    const dy = Math.max(r.y - c.y, 0, c.y - (r.y + r.height))
    const gap = Math.hypot(dx, dy)
    if (gap <= within && (!best || gap < best.gap)) best = { id, gap }
  }
  return best?.id ?? null
}

// --- snapping ----------------------------------------------------------------------------------

export const GRID = 8
export interface Guides {
  x: number | null
  y: number | null
}

/** Line a dragged box up with the edges and centres of others, or with the grid. */
export function snap(
  box: Rect,
  others: Iterable<Rect>,
  reach: number,
): { x: number; y: number; guides: Guides } {
  const near: Record<'x' | 'y', { by: number; line: number } | null> = { x: null, y: null }
  for (const other of others) {
    for (const [axis, size] of [
      ['x', 'width'],
      ['y', 'height'],
    ] as const) {
      const stops = (r: Rect) => [r[axis], r[axis] + r[size] / 2, r[axis] + r[size]]
      for (const line of stops(other)) {
        for (const own of stops(box)) {
          const by = line - own
          if (Math.abs(by) <= reach && Math.abs(by) < Math.abs(near[axis]?.by ?? Infinity))
            near[axis] = { by, line }
        }
      }
    }
  }
  const place = (axis: 'x' | 'y') =>
    near[axis] ? box[axis] + near[axis].by : Math.round(box[axis] / GRID) * GRID
  return {
    x: place('x'),
    y: place('y'),
    guides: { x: near.x?.line ?? null, y: near.y?.line ?? null },
  }
}

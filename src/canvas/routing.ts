/**
 * How a connection runs between two boxes: straight pieces that go around cards and titles. Pure.
 *
 * The server plans with the same route (`diagram/domain/routes.py`), so the agent keeps drawings off
 * the lines people see. Both are checked against the same examples (`src/test/fixtures/edge-routes.json`):
 * change one, change the other.
 */
import { type Rect, type Side, SIDES, sidesFor } from './collisions'

export type Point = readonly [number, number]
export interface Route {
  source: Side
  target: Side
  points: Point[]
  /** Cards and titles it runs across (0: a clear line). */
  covered: number
}

const OUT: Record<Side, Point> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }
const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
const STUB = 20
const CLEAR = 6
const LANE = 14
const MAX_LANES = 12
const TITLE = { width: 180, height: 36 }
const COST = { card: 1000, title: 200, side: 30, bend: 20, length: 0.2 }

export const titleOf = (container: Rect): Rect => ({
  x: container.x,
  y: container.y,
  width: Math.min(container.width, TITLE.width),
  height: TITLE.height,
})

/** The cheapest way from one box to the other. `cards` does not hold the two boxes. */
export function route(
  source: Rect,
  target: Rect,
  cards: readonly Rect[],
  titles: readonly Rect[],
): Route {
  const facing = sidesFor(source, target)
  const usual = [facing.source, facing.target] as const
  const search = { usual, source, target, cards, titles }
  let best = cheapest([usual], search, false)
  if (best?.route.covered === 0) return best.route
  const pairs = [
    usual,
    ...SIDES.flatMap((s) => SIDES.map((t) => [s, t] as const)).filter(
      ([s, t]) => s !== usual[0] || t !== usual[1],
    ),
  ]
  for (const lanes of [false, true]) {
    const found = cheapest(pairs, search, lanes)
    if (found && (!best || found.cost < best.cost)) best = found
    if (best?.route.covered === 0) break
  }
  if (best) return best.route
  const points = [pointOf(source, usual[0]), pointOf(target, usual[1])]
  return { source: usual[0], target: usual[1], points, covered: 0 }
}

interface Search {
  usual: readonly [Side, Side]
  source: Rect
  target: Rect
  cards: readonly Rect[]
  titles: readonly Rect[]
}

function cheapest(
  pairs: readonly (readonly [Side, Side])[],
  { usual, source, target, cards, titles }: Search,
  lanes: boolean,
): { cost: number; route: Route } | null {
  let best: { cost: number; route: Route } | null = null
  for (const [s, t] of pairs) {
    const a = pointOf(source, s)
    const b = pointOf(target, t)
    const stub = stubOf(a, b, s, t)
    const a2: Point = [a[0] + OUT[s][0] * stub, a[1] + OUT[s][1] * stub]
    const b2: Point = [b[0] + OUT[t][0] * stub, b[1] + OUT[t][1] * stub]
    for (const between of ways(a2, b2, lanes ? cards : [])) {
      const points = tidy([a, a2, ...between, b2, b])
      const inner = [a2, ...between, b2]
      if (!points || hits(inner, source, -1) || hits(inner, target, -1)) continue
      let covered = 0
      let cost =
        COST.side * (Number(s !== usual[0]) + Number(t !== usual[1])) +
        COST.bend * (points.length - 2) +
        COST.length * lengthOf(points)
      const limit = best ? best.cost - 1e-6 : Infinity
      const add = (boxes: readonly Rect[], price: number) => {
        for (const box of boxes) {
          if (cost >= limit) return // already worse than what we have
          if (!hits(points, box)) continue
          cost += price
          covered += 1
        }
      }
      add(cards, COST.card)
      add(titles, COST.title)
      if (cost < limit) best = { cost, route: { source: s, target: t, points, covered } }
    }
  }
  return best
}

const lengthOf = (points: readonly Point[]) =>
  points
    .slice(1)
    .reduce((sum, p, i) => sum + Math.abs(p[0] - points[i]![0]) + Math.abs(p[1] - points[i]![1]), 0)

function pointOf(box: Rect, side: Side): Point {
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  if (side === 'top') return [cx, box.y]
  if (side === 'right') return [box.x + box.width, cy]
  if (side === 'bottom') return [cx, box.y + box.height]
  return [box.x, cy]
}

/** Shorter when the two sides face each other closely. */
function stubOf(a: Point, b: Point, s: Side, t: Side): number {
  if (t !== OPPOSITE[s]) return STUB
  const gap = (b[0] - a[0]) * OUT[s][0] + (b[1] - a[1]) * OUT[s][1]
  return gap > 0 ? Math.min(STUB, gap / 2) : STUB
}

/** The bends between the two stubs: two with the middle piece in a lane, or one corner. */
function ways(a: Point, b: Point, cards: readonly Rect[]): Point[][] {
  const x = (a[0] + b[0]) / 2
  const y = (a[1] + b[1]) / 2
  const xs = lanesOf(
    cards.flatMap((c) => [c.x - LANE, c.x + c.width + LANE]),
    x,
  )
  const ys = lanesOf(
    cards.flatMap((c) => [c.y - LANE, c.y + c.height + LANE]),
    y,
  )
  return [
    ...[x, ...xs].map((at): Point[] => [
      [at, a[1]],
      [at, b[1]],
    ]),
    ...[y, ...ys].map((at): Point[] => [
      [a[0], at],
      [b[0], at],
    ]),
    [[b[0], a[1]]],
    [[a[0], b[1]]],
  ]
}

const lanesOf = (found: number[], middle: number) =>
  [...new Set(found)]
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b)
    .slice(0, MAX_LANES)

/** Without the points that change nothing; `null` when the line turns back on itself. */
function tidy(points: readonly Point[]): Point[] | null {
  const out: Point[] = []
  for (const point of points) {
    const last = out.at(-1)
    if (last && Math.hypot(last[0] - point[0], last[1] - point[1]) < 0.01) continue
    out.push(point)
    while (out.length > 2) {
      const [p, q, r] = out.slice(-3) as [Point, Point, Point]
      const one = [q[0] - p[0], q[1] - p[1]] as const
      const two = [r[0] - q[0], r[1] - q[1]] as const
      if (Math.abs(one[0] * two[1] - one[1] * two[0]) > 0.01) break
      if (one[0] * two[0] + one[1] * two[1] < 0) return null
      out.splice(-2, 1)
    }
  }
  return out
}

function hits(points: readonly Point[], box: Rect, room = CLEAR): boolean {
  const left = box.x - room
  const top = box.y - room
  const right = box.x + box.width + room
  const bottom = box.y + box.height + room
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    if (
      Math.min(a[0], b[0]) < right &&
      Math.max(a[0], b[0]) > left &&
      Math.min(a[1], b[1]) < bottom &&
      Math.max(a[1], b[1]) > top
    )
      return true
  }
  return false
}

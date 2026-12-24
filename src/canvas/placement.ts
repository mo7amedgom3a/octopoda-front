/**
 * Where a dragged node may land.
 *
 * - A node inside a container stays inside it while dragged (`clampToParent`); changing parent is
 *   an explicit gesture (hold Alt), so an EC2 instance can't slip out of its subnet by accident.
 * - A dropped node never covers a sibling: `freeSpot` moves it to the nearest free spot.
 * - Edges attach to the side of each node that faces the other (`sidesFor`).
 *
 * All rects are absolute flow coordinates unless noted.
 */
import { overlaps, type Rect } from './collisions'
export { SIDES, sidesFor, type Side } from './collisions'
import { CONTAINER_PADDING, type FlowModel } from './model'

/** Space kept between siblings after a drop. */
export const DROP_GAP = 16

/** The parent's content box (inside its padding), absolute. Null for the canvas. */
export function contentBox(
  model: Pick<FlowModel, 'rects' | 'padding'>,
  parentId: string | null,
): Rect | null {
  if (!parentId) return null
  const rect = model.rects.get(parentId)
  if (!rect) return null
  const pad = model.padding.get(parentId) ?? CONTAINER_PADDING
  return {
    x: rect.x + pad.left,
    y: rect.y + pad.top,
    width: Math.max(0, rect.width - pad.left - pad.right),
    height: Math.max(0, rect.height - pad.top - pad.bottom),
  }
}

/**
 * A child's position (relative to its parent's top-left, as React Flow keeps it) clamped so the
 * child stays inside the parent's content box. A child bigger than the box sticks to its top-left.
 */
export function clampToParent(
  model: Pick<FlowModel, 'rects' | 'padding'>,
  parentId: string,
  size: { width: number; height: number },
  position: { x: number; y: number },
): { x: number; y: number } {
  const rect = model.rects.get(parentId)
  if (!rect) return position
  const pad = model.padding.get(parentId) ?? CONTAINER_PADDING
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))
  return {
    x: clamp(position.x, pad.left, rect.width - pad.right - size.width),
    y: clamp(position.y, pad.top, rect.height - pad.bottom - size.height),
  }
}

const fits = (r: Rect, bounds: Rect | null) =>
  !bounds ||
  (r.x >= bounds.x - 0.5 &&
    r.y >= bounds.y - 0.5 &&
    r.x + r.width <= bounds.x + bounds.width + 0.5 &&
    r.y + r.height <= bounds.y + bounds.height + 0.5)

const clear = (r: Rect, obstacles: readonly Rect[], gap: number) =>
  obstacles.every((o) => !overlaps(r, o, gap))

/**
 * The nearest spot to `rect` that keeps `gap` from every obstacle. Prefers spots inside `bounds`
 * (the parent's content box); if none fits there, the nearest spot right of or below the box's
 * origin (the server grows an unpinned parent right and down to fit).
 */
export function freeSpot(
  rect: Rect,
  obstacles: readonly Rect[],
  bounds: Rect | null,
  gap = DROP_GAP,
): { x: number; y: number } {
  if (clear(rect, obstacles, gap)) return { x: rect.x, y: rect.y }
  const step = 8
  const maxRing = 400
  let outside: { x: number; y: number } | null = null
  for (let ring = 1; ring <= maxRing; ring++) {
    const d = ring * step
    let best: { x: number; y: number; dist: number } | null = null
    // Walk the square ring at distance d; keep the closest free candidate on it.
    for (let i = -ring; i <= ring; i++) {
      const offsets = [
        [i * step, -d],
        [i * step, d],
        [-d, i * step],
        [d, i * step],
      ] as const
      for (const [ox, oy] of offsets) {
        const c = { ...rect, x: rect.x + ox, y: rect.y + oy }
        if (!clear(c, obstacles, gap)) continue
        const dist = ox * ox + oy * oy
        if (fits(c, bounds)) {
          if (!best || dist < best.dist) best = { x: c.x, y: c.y, dist }
        } else if (!outside && (!bounds || (c.x >= bounds.x && c.y >= bounds.y))) {
          // A container grows right and down only, so overflow goes that way.
          outside = { x: c.x, y: c.y }
        }
      }
    }
    if (best) return { x: best.x, y: best.y }
    // Nothing inside the bounds yet; once we're far past them, take the first spot found outside.
    if (outside && bounds && d > Math.max(bounds.width, bounds.height)) return outside
  }
  return outside ?? { x: rect.x, y: rect.y }
}

/**
 * Where each dropped node lands without covering a sibling. Nodes are resolved in order, so two
 * nodes dropped together don't land on each other either.
 */
export function resolveDrop(
  model: Pick<FlowModel, 'rects' | 'padding' | 'parentOf'>,
  drops: readonly { id: string; parentId: string | null; at: { x: number; y: number } }[],
  gap = DROP_GAP,
): Map<string, { x: number; y: number }> {
  const moving = new Set(drops.map((d) => d.id))
  const out = new Map<string, { x: number; y: number }>()
  const placed: { parentId: string | null; rect: Rect }[] = []
  for (const d of drops) {
    const size = model.rects.get(d.id)
    if (!size) {
      out.set(d.id, d.at)
      continue
    }
    const rect = { x: d.at.x, y: d.at.y, width: size.width, height: size.height }
    const obstacles: Rect[] = []
    for (const [id, parent] of model.parentOf) {
      if (moving.has(id) || (parent ?? null) !== d.parentId) continue
      const r = model.rects.get(id)
      if (r) obstacles.push(r)
    }
    for (const p of placed) if (p.parentId === d.parentId) obstacles.push(p.rect)
    const at = freeSpot(rect, obstacles, contentBox(model, d.parentId), gap)
    out.set(d.id, at)
    placed.push({ parentId: d.parentId, rect: { ...rect, ...at } })
  }
  return out
}

/**
 * The new ends of a re-pointed connection. In loose mode React Flow may report the grabbed end as
 * the source, so match on the end that stayed put. Null when nothing changed.
 */
export function reconnectEnds(
  old: { source: string; target: string },
  c: { source: string; target: string },
): { from: string; to: string } | null {
  let ends: { from: string; to: string } | null = null
  if (c.source === old.source) ends = { from: old.source, to: c.target }
  else if (c.target === old.target) ends = { from: c.source, to: old.target }
  else if (c.source === old.target) ends = { from: c.target, to: old.target }
  else if (c.target === old.source) ends = { from: old.source, to: c.source }
  if (!ends || (ends.from === old.source && ends.to === old.target)) return null
  return ends
}

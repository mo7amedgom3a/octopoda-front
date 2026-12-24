/**
 * Client geometry helpers.
 *
 * The backend owns packing. These helpers only check/report what the backend sent; they must never
 * auto-place nodes or reorder siblings (that caused the original overlapping fallbacks).
 */

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  )
}

export function assertNoOverlap(rects: readonly Rect[]): string[] {
  const collisions: string[] = []
  for (let index = 0; index < rects.length; index += 1) {
    const first = rects[index]
    if (!first) continue
    for (let other = index + 1; other < rects.length; other += 1) {
      const second = rects[other]
      if (second && overlaps(first, second)) {
        collisions.push(`${index}:${other}`)
      }
    }
  }
  return collisions
}

export function offsetRect(rect: Rect, x: number, y: number): Rect {
  return { ...rect, x: rect.x + x, y: rect.y + y }
}

export type Side = 'top' | 'right' | 'bottom' | 'left'
/** Where a node's connection handles sit. */
export const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left']

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

/** The sides of `from` and `to` that face each other. */
export function sidesFor(from: Rect, to: Rect): { source: Side; target: Side } {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2)
  const dy = to.y + to.height / 2 - (from.y + from.height / 2)
  // Compare against the combined sizes so wide nodes side by side still use left/right.
  const horizontal =
    Math.abs(dx) / Math.max(1, from.width + to.width) >=
    Math.abs(dy) / Math.max(1, from.height + to.height)
  const source: Side = horizontal ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'bottom' : 'top'
  return { source, target: OPPOSITE[source] }
}

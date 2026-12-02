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

import { describe, expect, it } from 'vitest'

import { overlaps, sidesFor } from '@/canvas/collisions'
import type { Padding, Rect } from '@/canvas/model'
import { clampToParent, freeSpot, reconnectEnds, resolveDrop } from '@/canvas/placement'
import { OVERRIDE_TTL_MS, useCanvasUi } from '@/canvas/ui-store'

const PAD: Padding = { top: 48, right: 24, bottom: 24, left: 24 }

/** subnet (container) at 0,0 400×300 holding web-1 and web-2. */
function model() {
  const rects = new Map<string, Rect>([
    ['subnet', { x: 0, y: 0, width: 400, height: 300 }],
    ['web1', { x: 24, y: 48, width: 160, height: 60 }],
    ['web2', { x: 200, y: 48, width: 160, height: 60 }],
  ])
  return {
    rects,
    padding: new Map([['subnet', PAD]]),
    parentOf: new Map<string, string | null>([
      ['subnet', null],
      ['web1', 'subnet'],
      ['web2', 'subnet'],
    ]),
  }
}

describe('sidesFor', () => {
  const a = { x: 0, y: 0, width: 100, height: 50 }
  it('uses left/right for nodes side by side', () => {
    expect(sidesFor(a, { ...a, x: 300 })).toEqual({ source: 'right', target: 'left' })
    expect(sidesFor(a, { ...a, x: -300 })).toEqual({ source: 'left', target: 'right' })
  })
  it('uses top/bottom for stacked nodes', () => {
    expect(sidesFor(a, { ...a, y: 200 })).toEqual({ source: 'bottom', target: 'top' })
    expect(sidesFor(a, { ...a, y: -200 })).toEqual({ source: 'top', target: 'bottom' })
  })
})

describe('clampToParent', () => {
  it('keeps a child inside its parent content box', () => {
    const m = model()
    const size = { width: 160, height: 60 }
    expect(clampToParent(m, 'subnet', size, { x: -500, y: -500 })).toEqual({ x: 24, y: 48 })
    expect(clampToParent(m, 'subnet', size, { x: 900, y: 900 })).toEqual({ x: 216, y: 216 })
    expect(clampToParent(m, 'subnet', size, { x: 100, y: 100 })).toEqual({ x: 100, y: 100 })
  })
})

describe('freeSpot / resolveDrop', () => {
  it('leaves a clear drop alone', () => {
    const at = { x: 24, y: 200 }
    expect(resolveDrop(model(), [{ id: 'web1', parentId: 'subnet', at }]).get('web1')).toEqual(at)
  })

  it('moves a node dropped on a sibling to the nearest free spot inside the parent', () => {
    const m = model()
    const at = resolveDrop(m, [{ id: 'web1', parentId: 'subnet', at: { x: 205, y: 52 } }]).get(
      'web1',
    )!
    const landed = { ...at, width: 160, height: 60 }
    expect(overlaps(landed, m.rects.get('web2')!, 16)).toBe(false)
    // Still inside the subnet's content box.
    expect(landed.x).toBeGreaterThanOrEqual(24)
    expect(landed.y).toBeGreaterThanOrEqual(48)
    expect(landed.x + landed.width).toBeLessThanOrEqual(376)
    expect(landed.y + landed.height).toBeLessThanOrEqual(276)
  })

  it('keeps two nodes dropped together apart', () => {
    const m = model()
    const spots = resolveDrop(m, [
      { id: 'web1', parentId: 'subnet', at: { x: 24, y: 160 } },
      { id: 'web2', parentId: 'subnet', at: { x: 30, y: 165 } },
    ])
    const a = { ...spots.get('web1')!, width: 160, height: 60 }
    const b = { ...spots.get('web2')!, width: 160, height: 60 }
    expect(overlaps(a, b, 16)).toBe(false)
  })

  it('goes outside the bounds only when nothing fits inside', () => {
    const bounds = { x: 0, y: 0, width: 100, height: 100 }
    const blocker = { x: 0, y: 0, width: 100, height: 100 }
    const at = freeSpot({ x: 0, y: 0, width: 50, height: 50 }, [blocker], bounds)
    expect(overlaps({ ...at, width: 50, height: 50 }, blocker, 16)).toBe(false)
    // Never left of or above the parent's content origin: containers only grow right and down.
    expect(at.x).toBeGreaterThanOrEqual(0)
    expect(at.y).toBeGreaterThanOrEqual(0)
  })
})

describe('reconnectEnds', () => {
  const old = { source: 'a', target: 'b' }
  it('re-points the target end', () => {
    expect(reconnectEnds(old, { source: 'a', target: 'c' })).toEqual({ from: 'a', to: 'c' })
  })
  it('re-points the source end, whichever way React Flow reports it', () => {
    expect(reconnectEnds(old, { source: 'c', target: 'b' })).toEqual({ from: 'c', to: 'b' })
    expect(reconnectEnds(old, { source: 'b', target: 'c' })).toEqual({ from: 'c', to: 'b' })
  })
  it('ignores a drop back on the same ends', () => {
    expect(reconnectEnds(old, { source: 'a', target: 'b' })).toBeNull()
  })
})

describe('override pruning', () => {
  it('keeps an override until the view shows the new spot', () => {
    const ui = useCanvasUi.getState()
    ui.override('web1', { x: 300, y: 100 })
    ui.ack('web1')
    const ackAt = useCanvasUi.getState().overrides.get('web1')!.ackAt!
    // A view fetched after the ack but computed before the move still has the old spot.
    ui.prune(new Map([['web1', { x: 24, y: 48 }]]), ackAt + 50)
    expect(useCanvasUi.getState().overrides.has('web1')).toBe(true)
    ui.prune(new Map([['web1', { x: 300, y: 100 }]]), ackAt + 100)
    expect(useCanvasUi.getState().overrides.has('web1')).toBe(false)
  })

  it('lets the view win after the TTL', () => {
    const ui = useCanvasUi.getState()
    ui.override('web2', { x: 300, y: 100 })
    ui.ack('web2')
    const ackAt = useCanvasUi.getState().overrides.get('web2')!.ackAt!
    ui.prune(new Map([['web2', { x: 0, y: 0 }]]), ackAt + OVERRIDE_TTL_MS + 1)
    expect(useCanvasUi.getState().overrides.has('web2')).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'

import type { FlowModel } from '../model'
import { computeAutoLayout, liftEdge } from './elk'

const parents = new Map<string, string | null>([
  ['vpc', null],
  ['a', 'vpc'],
  ['b', 'vpc'],
  ['a1', 'a'],
  ['b1', 'b'],
  ['s3', null],
])

describe('liftEdge', () => {
  it('raises both ends to the children of the shared container', () => {
    expect(liftEdge(parents, 'a1', 'b1')).toEqual(['vpc', 'a', 'b'])
    expect(liftEdge(parents, 'a1', 's3')).toEqual([null, 'vpc', 's3'])
    expect(liftEdge(parents, 'a', 'b')).toEqual(['vpc', 'a', 'b'])
  })

  it('drops an edge between a container and something inside it', () => {
    expect(liftEdge(parents, 'vpc', 'a1')).toBeNull()
    expect(liftEdge(parents, 'b1', 'b')).toBeNull()
  })
})

describe('computeAutoLayout', () => {
  it('packs many unconnected children into a wide grid, not one column', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => `n${i}`)
    const rects = new Map([['vpc', { x: 0, y: 0, width: 360, height: 240 }]])
    const parentOf = new Map<string, string | null>([['vpc', null]])
    for (const id of ids) {
      rects.set(id, { x: 0, y: 0, width: 200, height: 72 })
      parentOf.set(id, 'vpc')
    }
    const model = {
      nodes: [{ id: 'vpc' }, ...ids.map((id) => ({ id }))],
      edges: [],
      rects,
      padding: new Map([['vpc', { top: 48, right: 24, bottom: 24, left: 24 }]]),
      parentOf,
    } as unknown as FlowModel

    const boxes = await computeAutoLayout(model)

    const vpc = boxes.get('vpc')!
    expect(vpc.width).toBeGreaterThan(vpc.height)
    expect(new Set(ids.map((id) => boxes.get(id)!.x)).size).toBeGreaterThanOrEqual(4)
  })

  it("places a card's children beside it and shrinks a stretched card", async () => {
    const model = {
      nodes: [{ id: 'vpc' }, { id: 'sg' }, { id: 'rule' }],
      edges: [],
      rects: new Map([
        ['vpc', { x: 0, y: 0, width: 360, height: 240 }],
        ['sg', { x: 0, y: 0, width: 224, height: 844 }],
        ['rule', { x: 0, y: 0, width: 200, height: 64 }],
      ]),
      padding: new Map([['vpc', { top: 48, right: 24, bottom: 24, left: 24 }]]),
      parentOf: new Map<string, string | null>([
        ['vpc', null],
        ['sg', 'vpc'],
        ['rule', 'sg'],
      ]),
    } as unknown as FlowModel

    const boxes = await computeAutoLayout(model)

    const sg = boxes.get('sg')!
    const rule = boxes.get('rule')!
    expect(sg.height).toBeLessThan(844)
    const apart =
      rule.x >= sg.x + sg.width ||
      sg.x >= rule.x + rule.width ||
      rule.y >= sg.y + sg.height ||
      sg.y >= rule.y + rule.height
    expect(apart).toBe(true)
  })
})

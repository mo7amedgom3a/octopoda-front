/** Connections go around cards and titles, exactly as the server plans them. */
import type { Rect } from '@/canvas/collisions'
import type { DrawingConnector } from '@/canvas/drawing/document'
import { layLine } from '@/canvas/drawing/geometry'
import { route } from '@/canvas/routing'

import cases from './fixtures/edge-routes.json'

const box = ([x, y, width, height]: number[]) => ({ x, y, width, height }) as Rect

it.each(cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
  const found = route(box(c.source), box(c.target), c.cards.map(box), c.titles.map(box))
  expect({ source: found.source, target: found.target, covered: found.covered }).toEqual({
    source: c.route.source,
    target: c.route.target,
    covered: c.route.covered,
  })
  expect(found.points).toHaveLength(c.route.points.length)
  found.points.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(c.route.points[i]![0]!, 1)
    expect(y).toBeCloseTo(c.route.points[i]![1]!, 1)
  })
})

describe('a drawn line', () => {
  const rects = new Map<string, Rect>([
    ['a', box([0, 0, 220, 76])],
    ['b', box([800, 0, 220, 76])],
    ['wall', box([400, -20, 220, 120])],
  ])
  const blocks = { cards: [...rects].map(([id, rect]) => ({ id, rect })), titles: [] }
  const line = (more = {}) =>
    ({
      id: 'l',
      source: { x: 0, y: 0, component: 'a' },
      target: { x: 0, y: 0, component: 'b' },
      ...more,
    }) as DrawingConnector

  it('goes around what is between its ends', () => {
    const { way } = layLine(line(), rects, blocks)
    expect(way!.some((p) => p.y < -20 || p.y > 100)).toBe(true)
  })

  it('keeps the bends, sides and styles a person chose', () => {
    expect(layLine(line({ waypoints: [{ x: 300, y: 300 }] }), rects, blocks).way).toBeUndefined()
    expect(layLine(line({ routing: 'straight' }), rects, blocks).way).toBeUndefined()
    const sided = line({ source: { x: 0, y: 0, component: 'a', side: 'top' } })
    expect(layLine(sided, rects, blocks)).toMatchObject({ source: { side: 'top' } })
    expect(layLine(sided, rects, blocks).way).toBeUndefined()
  })
})

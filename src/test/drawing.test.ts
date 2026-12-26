import { http, HttpResponse } from 'msw'

import {
  add,
  align,
  connectorEnds,
  copyOf,
  createItem,
  distribute,
  type Drawing,
  type DrawingConnector,
  type DrawingItem,
  EMPTY,
  itemRect,
  MAX_ITEMS,
  merge,
  moveItems,
  pasted,
  remove,
  reorder,
  settle,
  thingsOf,
} from '@/canvas/drawing/document'
import { endAt, linePath, snap } from '@/canvas/drawing/geometry'
import { drawingKey, lastDrawingEdit, setComponentRects, useDrawing } from '@/canvas/drawing/store'
import { flushDrawing } from '@/services/layout.service'

import { server } from './msw'

const box = (id: string, x: number, y = 0, extra: Partial<DrawingItem> = {}): DrawingItem => ({
  id,
  type: 'shape',
  shape: 'rectangle',
  x,
  y,
  width: 100,
  height: 50,
  ...extra,
})
const line = (
  id: string,
  source: string,
  target: string,
  extra: Partial<DrawingConnector> = {},
): DrawingConnector => ({
  id,
  source: { x: 0, y: 0, item: source },
  target: { x: 0, y: 0, item: target },
  ...extra,
})
const none = new Map()
const view = (drawing: unknown) => ({
  architectureId: 'arc_1',
  viewId: 'default',
  revision: 1,
  components: [],
  connections: [],
  viewport: {},
  page: { id: 'default', kind: 'main', title: 'Main diagram' },
  drawing,
})

describe('drawing document', () => {
  it('a line leaves from the sides that face each other, and follows what it joins', () => {
    const doc: Drawing = { items: [box('a', 0), box('b', 300)], connectors: [line('l', 'a', 'b')] }
    expect(connectorEnds(doc.connectors[0]!, thingsOf(doc, none))).toMatchObject({
      source: { x: 100, y: 25, side: 'right' },
      target: { x: 300, y: 25, side: 'left' },
    })
    const moved = moveItems(doc, new Map([['b', { x: 0, y: 300 }]]), none)
    expect(connectorEnds(moved.connectors[0]!, thingsOf(moved, none)).source.side).toBe('bottom')
  })

  it('an anchored item follows its component, and stays put when the component is gone', () => {
    const item = box('a', 0, 0, { anchor: { component: 'cmp_1', dx: 10, dy: -5 } })
    const at = new Map([['cmp_1', { x: 200, y: 100, width: 220, height: 76 }]])
    expect(itemRect(item, at)).toMatchObject({ x: 210, y: 95 })
    const doc = settle({ items: [item], connectors: [] }, at)
    expect(itemRect(doc.items[0]!, none)).toMatchObject({ x: 210, y: 95 })
  })

  it('bends move only when both ends moved', () => {
    const doc: Drawing = {
      items: [box('a', 0), box('b', 300)],
      connectors: [line('l', 'a', 'b', { waypoints: [{ x: 150, y: 200 }] })],
    }
    const one = moveItems(doc, new Map([['a', { x: 10, y: 10 }]]), none)
    expect(one.connectors[0]!.waypoints).toEqual([{ x: 150, y: 200 }])
    const both = moveItems(
      doc,
      new Map([
        ['a', { x: 10, y: 10 }],
        ['b', { x: 310, y: 10 }],
      ]),
      none,
    )
    expect(both.connectors[0]!.waypoints).toEqual([{ x: 160, y: 210 }])
  })

  it('deleting an item takes its lines; a locked item stays', () => {
    const doc: Drawing = {
      items: [box('a', 0), box('b', 300), box('c', 600, 0, { locked: true })],
      connectors: [line('l', 'a', 'b'), line('m', 'b', 'c')],
    }
    const left = remove(doc, new Set(['a', 'c']))
    expect(left.items.map((i) => i.id)).toEqual(['b', 'c'])
    expect(left.connectors.map((c) => c.id)).toEqual(['m'])
  })

  it('aligns, distributes and reorders', () => {
    const doc: Drawing = {
      items: [box('a', 0, 0), box('b', 130, 40), box('c', 500, 90)],
      connectors: [],
    }
    const all = new Set(['a', 'b', 'c'])
    expect(align(doc, all, 'bottom', none).items.map((i) => i.y)).toEqual([90, 90, 90])
    expect(distribute(doc, all, 'x', none).items.map((i) => i.x)).toEqual([0, 250, 500])
    expect(reorder(doc, new Set(['b']), 'back').items[1]!.z).toBeLessThan(0)
  })

  it('a copy has its own ids, and lines between copied items stay attached to the copies', () => {
    const doc: Drawing = {
      items: [box('a', 0, 0, { group: 'g' }), box('b', 300, 0, { group: 'g' }), box('c', 600)],
      connectors: [line('l', 'a', 'b'), line('m', 'b', 'c')],
    }
    const copy = pasted(copyOf(doc, new Set(['a', 'b']), none), { x: 10, y: 10 })
    const [a, b] = copy.items
    expect(copy.connectors).toHaveLength(1)
    expect(copy.connectors[0]).toMatchObject({ source: { item: a!.id }, target: { item: b!.id } })
    expect(a!.group).toBe(b!.group)
    expect(a!.group).not.toBe('g')
    expect(new Set(add(doc, copy).items.map((i) => i.id)).size).toBe(5)
  })

  it('merges two people: each keeps what they touched', () => {
    const base: Drawing = {
      items: [box('a', 0), box('b', 100), box('c', 200)],
      connectors: [line('l', 'a', 'c')],
    }
    const mine: Drawing = { ...base, items: [box('a', 50), box('c', 200), box('new', 400)] }
    const theirs: Drawing = {
      items: [box('a', 0), box('b', 100, 77), box('theirs', 900)],
      connectors: [line('l', 'a', 'c')],
    }
    const out = merge(base, mine, theirs)
    expect(out.items.map((i) => [i.id, i.x])).toEqual([
      ['a', 50], // I moved it
      ['theirs', 900],
      ['new', 400],
    ])
    // They deleted c: the line keeps its place with a free end.
    expect(out.connectors[0]!.target.item).toBeUndefined()
  })
})

describe('drawing store', () => {
  const key = drawingKey('arc_1', 'default')
  const state = () => useDrawing.getState()
  const xs = () => state().pages[key]!.doc.items.map((i) => i.x)
  beforeEach(() => {
    useDrawing.setState({ pages: {}, active: null, selection: [], clipboard: null })
    setComponentRects(none)
    state().open(key)
    state().receive(key, { revision: 3, items: [box('pres_a', 0)], connectors: [] })
  })

  it('undoes and redoes, and a new edit clears the redo', () => {
    const to = (x: number) =>
      state().edit((d) => moveItems(d, new Map([['pres_a', { x, y: 0 }]]), none))
    to(10)
    to(20)
    expect(lastDrawingEdit()).toBeGreaterThan(0)
    state().undo()
    expect(xs()).toEqual([10])
    state().redo()
    expect(xs()).toEqual([20])
    state().undo()
    to(5)
    state().redo()
    expect(xs()).toEqual([5])
  })

  it('keeps unsaved edits when the view arrives, and takes a newer drawing otherwise', () => {
    state().receive(key, { revision: 4, items: [box('pres_a', 7)], connectors: [] })
    expect(xs()).toEqual([7])
    state().edit((d) => moveItems(d, new Map([['pres_a', { x: 9, y: 0 }]]), none))
    state().receive(key, { revision: 5, items: [], connectors: [] })
    expect(xs()).toEqual([9])
  })

  it('refuses to go over the cap', () => {
    const many = Array.from({ length: MAX_ITEMS }, () =>
      createItem({ type: 'text' }, { x: 0, y: 0 }),
    )
    expect(state().edit((d) => add(d, { ...EMPTY, items: many }))).toBe(false)
    expect(xs()).toEqual([0])
  })

  it('saves from its revision, and merges when someone saved first', async () => {
    const seen: number[] = []
    let stored: { revision: number; items: DrawingItem[]; connectors: DrawingConnector[] } = {
      revision: 4,
      items: [box('pres_a', 0), box('pres_theirs', 500)],
      connectors: [],
    }
    server.use(
      http.put('*/v1/architectures/arc_1/drawing', async ({ request }) => {
        const body = (await request.json()) as {
          expectedRevision: number
          items: DrawingItem[]
          connectors: DrawingConnector[]
        }
        seen.push(body.expectedRevision)
        if (body.expectedRevision !== stored.revision)
          return HttpResponse.json(
            { error: { code: 'OCTO_LAY_409_DRAWING_MOVED', message: 'moved' } },
            { status: 409 },
          )
        stored = { ...body, revision: stored.revision + 1 }
        return HttpResponse.json(stored)
      }),
      http.get('*/v1/architectures/arc_1/view', () => HttpResponse.json(view(stored))),
    )
    state().edit((d) => moveItems(d, new Map([['pres_a', { x: 42, y: 0 }]]), none))
    await flushDrawing(key)
    expect(seen).toEqual([3, 4])
    expect(stored.items.map((i) => [i.id, i.x])).toEqual([
      ['pres_a', 42],
      ['pres_theirs', 500],
    ])
    const page = state().pages[key]!
    expect(page.revision).toBe(5)
    expect(page.doc).toBe(page.saved)
  })
})

describe('drawn lines', () => {
  const from = { x: 0, y: 0, side: 'right' as const }
  const to = { x: 200, y: 100, side: 'left' as const }

  it('arrows point into what the line ends on, for every routing', () => {
    for (const routing of ['elbow', 'curved'] as const)
      expect(linePath({ routing }, from, to).endAngle).toBeCloseTo(0)
    expect(linePath({ routing: 'straight' }, from, to).endAngle).toBeCloseTo(26.57, 1)
  })

  it('right-angled lines go through every bend and arrive square', () => {
    const bent = linePath({ routing: 'elbow', waypoints: [{ x: 100, y: 300 }] }, from, to)
    expect(bent.d).toContain('100 300')
    expect(bent.endAngle).toBeCloseTo(0)
    expect(bent.d).not.toContain('NaN')
  })

  it('an end lands on the topmost thing, near a side on that side, else free', () => {
    const things = [
      { id: 'cmp_vpc', rect: { x: 0, y: 0, width: 1000, height: 1000 }, frame: true },
      { id: 'cmp_fn', rect: { x: 100, y: 100, width: 200, height: 80 }, frame: false },
      { id: 'pres_icon', rect: { x: 280, y: 120, width: 48, height: 48 }, frame: false },
    ]
    expect(endAt({ x: 290, y: 130 }, things)).toMatchObject({ item: 'pres_icon' })
    expect(endAt({ x: 101, y: 141 }, things)).toMatchObject({ component: 'cmp_fn', side: 'left' })
    expect(endAt({ x: 600, y: 600 }, things)).toEqual({ x: 600, y: 600 })
    expect(endAt({ x: 2, y: 300 }, things)).toMatchObject({ component: 'cmp_vpc' })
  })

  it('a dragged box lines up with others before the grid', () => {
    const box = { x: 103, y: 13, width: 50, height: 50 }
    const out = snap(box, [{ x: 100, y: 500, width: 80, height: 20 }], 6)
    expect(out).toEqual({ x: 100, y: 16, guides: { x: 100, y: null } })
  })
})

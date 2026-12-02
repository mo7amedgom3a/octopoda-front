import { assertNoOverlap, overlaps } from '@/canvas/collisions'
import { resolvePath, selectPaths } from '@/sdui/bindings'
import { viewSchema } from '@/sdui/schema'

const view = {
  schemaVersion: '2026-11-30',
  architectureId: 'arc_1',
  viewId: 'default',
  revision: 3,
  layoutMode: 'auto',
  layoutRevision: 7,
  layoutHash: 'sha256:abc',
  bounds: { x: 0, y: 0, width: 640, height: 360 },
  components: [
    {
      id: 'cmp_1',
      type: 'container',
      ui: {
        edges: { left: true, right: true, top: true, bottom: true },
        position: { x: 0, y: 0 },
        absolutePosition: { x: 0, y: 0 },
        size: { width: 360, height: 240 },
        color: null,
        layout: {
          autoMargin: true,
          autoPadding: true,
          margin: 24,
          padding: { top: 48, right: 24, bottom: 24, left: 24 },
          source: 'auto',
        },
        collapsed: false,
        pinned: false,
      },
      resource: { cidr_block: '10.0.0.0/16' },
      parent: null,
      children: { childIds: ['cmp_2'] },
      version: 'v1',
      handle: 'orders-vpc',
      name: 'orders-vpc',
      kind: 'aws_vpc',
      iconUrl: null,
      isContainer: true,
      lifecycle: 'active',
    },
  ],
  connections: [],
  viewport: {},
  diagnostics: [],
}

describe('backend SDUI contract', () => {
  it('parses resolved geometry, numeric spacing and diagnostics', () => {
    const parsed = viewSchema.parse(view)
    expect(parsed.components[0]?.ui.layout.padding.top).toBe(48)
    expect(parsed.layoutHash).toBe('sha256:abc')
  })

  it('resolves stable component paths without leaking its own layout logic', () => {
    expect(resolvePath(view.components[0], 'ui.layout.margin')).toBe(24)
    expect(resolvePath(view.components[0], 'children.childIds[0]')).toBe('cmp_2')
    expect(selectPaths(view.components[0], ['ui.position.x', 'ui.size.width'])).toEqual({
      'ui.position.x': 0,
      'ui.size.width': 360,
    })
  })

  it('only reports collisions and never moves boxes', () => {
    const first = { x: 0, y: 0, width: 100, height: 100 }
    const second = { x: 100, y: 0, width: 100, height: 100 }
    expect(overlaps(first, second)).toBe(false)
    expect(assertNoOverlap([first, second])).toEqual([])
    expect(assertNoOverlap([first, { ...second, x: 50 }])).toEqual(['0:1'])
  })
})

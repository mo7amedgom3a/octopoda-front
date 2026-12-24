import { buildFlow, containerAt, contentOrigin, leafAt, toLayoutPosition } from '@/canvas/model'
import { canConnect, canPlace, intentFamily } from '@/canvas/rules'
import type { KindOut, ViewOut } from '@/shared/api/sdk'
import { toGraphData } from '@/stores/graph'

const kind = (typeKey: string, extra: Partial<KindOut> = {}): KindOut =>
  ({
    typeKey,
    displayName: typeKey.replace('aws_', ''),
    provider: 'aws',
    service: 's',
    category: 'compute',
    canonicalKind: null,
    scopeLevel: 'region',
    role: 'primary',
    isContainer: false,
    kindVersion: 1,
    sourceVersion: '1',
    iconKey: null,
    iconUrl: null,
    requiredAttrs: [],
    defaults: {},
    uiHints: {},
    allowedParents: [],
    parents: [],
    companions: [],
    connections: [],
    jsonSchema: {},
    ...extra,
  }) as unknown as KindOut

const catalog = new Map([
  ['aws_vpc', kind('aws_vpc', { isContainer: true })],
  ['aws_subnet', kind('aws_subnet', { isContainer: true, allowedParents: ['aws_vpc'] })],
  [
    'aws_lambda_function',
    kind('aws_lambda_function', {
      allowedParents: ['aws_subnet'],
      connections: [
        {
          direction: 'inbound',
          kind: 'aws_sqs_queue',
          intents: ['triggers'],
          actions: [],
          compiles: [],
        },
        {
          direction: 'outbound',
          kind: 'aws_s3_bucket',
          intents: ['reads_from', 'writes_to'],
          actions: [],
          compiles: [],
        },
      ],
    }),
  ],
  ['aws_sqs_queue', kind('aws_sqs_queue')],
  ['aws_s3_bucket', kind('aws_s3_bucket')],
])

const ui = (x: number, y: number, w: number, h: number, container = false) => ({
  edges: { left: true, right: true, top: true, bottom: true },
  position: { x: 0, y: 0 },
  absolutePosition: { x, y },
  size: { width: w, height: h },
  color: null,
  layout: {
    autoMargin: true,
    autoPadding: true,
    margin: 24,
    padding: container
      ? { top: 48, right: 24, bottom: 24, left: 24 }
      : { top: 0, right: 0, bottom: 0, left: 0 },
    source: 'auto',
  },
  collapsed: false,
  pinned: false,
})

const comp = (
  id: string,
  k: string,
  parent: string | null,
  u: ReturnType<typeof ui>,
  isContainer = false,
) => ({
  id,
  type: isContainer ? 'container' : 'node',
  ui: u,
  resource: {},
  parent: parent ? { parentId: parent } : null,
  children: null,
  version: id,
  handle: id,
  name: id,
  kind: k,
  iconUrl: null,
  isContainer,
  lifecycle: 'active',
})

const view = {
  architectureId: 'arc_1',
  viewId: 'default',
  revision: 1,
  components: [
    comp('fn', 'aws_lambda_function', 'sub', ui(272, 96, 220, 76)),
    comp('q', 'aws_sqs_queue', null, ui(0, 0, 200, 72)),
    comp('sub', 'aws_subnet', 'vpc', ui(248, 48, 280, 180, true), true),
    comp('vpc', 'aws_vpc', null, ui(224, 0, 360, 252, true), true),
  ],
  connections: [{ id: 'e1', fromId: 'q', toId: 'fn', intent: 'triggers', label: 'triggers' }],
  viewport: {},
} as unknown as ViewOut

describe('canvas rules', () => {
  it('judges placement from allowedParents', () => {
    expect(canPlace(catalog, 'aws_lambda_function', 'aws_subnet').ok).toBe(true)
    const bad = canPlace(catalog, 'aws_lambda_function', 'aws_vpc')
    expect(bad.ok).toBe(false)
    expect(bad.reason).toContain('only go inside a subnet')
    expect(canPlace(catalog, 'aws_sqs_queue', 'aws_vpc').reason).toContain('goes on the canvas')
    expect(canPlace(catalog, 'aws_sqs_queue', null).ok).toBe(true)
  })

  it('finds intents in both directions and explains refusals', () => {
    expect(canConnect(catalog, 'aws_sqs_queue', 'aws_lambda_function').intents).toEqual([
      'triggers',
    ])
    expect(canConnect(catalog, 'aws_lambda_function', 'aws_s3_bucket').intents).toEqual([
      'reads_from',
      'writes_to',
    ])
    const no = canConnect(catalog, 'aws_s3_bucket', 'aws_sqs_queue')
    expect(no.ok).toBe(false)
    expect(intentFamily('triggers')).toBe('event')
    expect(intentFamily('reads_writes')).toBe('data')
  })
})

describe('buildFlow', () => {
  it('nests children relative to their parent and orders parents first', () => {
    const m = buildFlow({ view, display: null, catalog, overrides: new Map() })
    expect(m.nodes.map((n) => n.id)).toEqual(['vpc', 'q', 'sub', 'fn'])
    const fn = m.nodes.find((n) => n.id === 'fn')!
    expect(fn.parentId).toBe('sub')
    expect(fn.position).toEqual({ x: 272 - 248, y: 96 - 48 })
    expect(m.edges).toHaveLength(1)
  })

  it('draws optimistic adds at their override, hides optimistic removals', () => {
    const graph = toGraphData({
      architectureId: 'arc_1',
      revision: 1,
      components: [],
      connections: [],
    })
    const add = (id: string, k: string, parentId: string | null) => ({
      id,
      handle: id,
      name: id,
      kind: k,
      parentId,
    })
    const display = {
      ...graph,
      components: Object.fromEntries(
        [
          add('vpc', 'aws_vpc', null),
          add('sub', 'aws_subnet', 'vpc'),
          add('new_1', 'aws_sqs_queue', null),
        ].map((c) => [c.id, c]),
      ),
    } as unknown as typeof graph
    const m = buildFlow({
      view,
      display,
      catalog,
      overrides: new Map([['new_1', { x: 600, y: 400 }]]),
    })
    expect(m.nodes.find((n) => n.id === 'fn')).toBeUndefined()
    expect(m.nodes.find((n) => n.id === 'q')).toBeUndefined()
    const ghost = m.nodes.find((n) => n.id === 'new_1')!
    expect(ghost.data.pending).toBe(true)
    expect(ghost.position).toEqual({ x: 600, y: 400 })
    expect(m.edges).toHaveLength(0)
  })

  it('finds drop targets and converts to the layout frame', () => {
    const m = buildFlow({ view, display: null, catalog, overrides: new Map() })
    expect(containerAt(m, { x: 300, y: 150 })).toBe('sub')
    expect(containerAt(m, { x: 230, y: 20 })).toBe('vpc')
    expect(containerAt(m, { x: 50, y: 30 })).toBeNull()
    expect(containerAt(m, { x: 300, y: 150 }, new Set(['sub']))).toBe('vpc')
    expect(leafAt(m, { x: 50, y: 30 })).toBe('q')
    expect(contentOrigin(m, 'sub')).toEqual({ x: 272, y: 96 })
    expect(toLayoutPosition(m, 'sub', { x: 312, y: 116 })).toEqual({ x: 40, y: 20 })
    expect(toLayoutPosition(m, null, { x: 10.4, y: 300 })).toEqual({ x: 10, y: 300 })
  })
})

describe('organized layouts', () => {
  const organized = {
    ...view,
    // The view folded `fn` away: its subnet is collapsed.
    components: [
      comp('q', 'aws_sqs_queue', null, ui(0, 0, 200, 72)),
      comp('sub', 'aws_subnet', 'vpc', { ...ui(248, 48, 280, 40, true), collapsed: true }, true),
      comp('vpc', 'aws_vpc', null, ui(224, 0, 360, 252, true), true),
    ],
    connections: [
      { id: 'e1', fromId: 'q', toId: 'sub', intent: 'triggers', label: 'triggers', folded: true },
    ],
    folded: ['fn'],
    hidden: [],
    zones: [
      {
        key: 'edge',
        title: 'Edge',
        parentId: null,
        rect: { x: -10, y: -10, width: 220, height: 100 },
      },
      {
        key: 'private',
        title: 'Private',
        parentId: 'vpc',
        rect: { x: 240, y: 40, width: 300, height: 200 },
      },
      { key: 'data', title: 'Data', parentId: 'gone', rect: { x: 0, y: 0, width: 10, height: 10 } },
    ],
    board: { x: -20, y: -20, width: 640, height: 360, frame: 'slide-16x9', scale: 3 },
  } as unknown as ViewOut

  it('draws zone bands under their level and the board behind everything', () => {
    const m = buildFlow({ view: organized, display: null, catalog, overrides: new Map() })
    const board = m.decor.find((d) => d.type === 'board')!
    expect(board.zIndex).toBeLessThan(0)
    expect(board.selectable).toBe(false)
    const root = m.decor.find((d) => d.type === 'zone' && !d.parentId)!
    expect(root.position).toEqual({ x: -10, y: -10 })
    const nested = m.decor.find((d) => d.parentId === 'vpc')!
    expect(nested.position).toEqual({ x: 240 - 224, y: 40 })
    // between the VPC (z 0) and its children (z 2): never over the subnets
    const sub = m.nodes.find((n) => n.id === 'sub')!
    expect(nested.zIndex).toBeGreaterThan(m.nodes.find((n) => n.id === 'vpc')!.zIndex!)
    expect(nested.zIndex).toBeLessThan(sub.zIndex!)
    expect(m.decor.some((d) => d.parentId === 'gone')).toBe(false) // its level is folded away
    expect(m.nodes.some((n) => n.id.startsWith('decor:'))).toBe(false)
  })

  it('does not draw folded components as pending additions and marks folded edges', () => {
    const graph = toGraphData({
      architectureId: 'arc_1',
      revision: 1,
      components: [],
      connections: [],
    })
    const add = (id: string, k: string, parentId: string | null) => ({
      id,
      handle: id,
      name: id,
      kind: k,
      parentId,
    })
    const display = {
      ...graph,
      components: Object.fromEntries(
        [
          add('vpc', 'aws_vpc', null),
          add('sub', 'aws_subnet', 'vpc'),
          add('fn', 'aws_lambda_function', 'sub'),
          add('q', 'aws_sqs_queue', null),
        ].map((c) => [c.id, c]),
      ),
      connections: { e1: { id: 'e1', fromId: 'q', toId: 'fn', intent: 'triggers' } },
    } as unknown as typeof graph
    const m = buildFlow({ view: organized, display, catalog, overrides: new Map() })
    expect(m.nodes.find((n) => n.id === 'fn')).toBeUndefined()
    const sub = m.nodes.find((n) => n.id === 'sub')!
    expect(sub.data.collapsed).toBe(true)
    expect(sub.data.folded).toBe(1)
    expect(m.edges).toHaveLength(1)
    expect(m.edges[0]!).toMatchObject({ source: 'q', target: 'sub', deletable: false })
    expect(m.edges[0]!.data?.folded).toBe(true)
  })
})

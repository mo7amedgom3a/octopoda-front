import { buildFlow } from '@/canvas/model'
import { insideOf, withComponents, withoutComponents } from '@/canvas/pages'
import type { PageKind, ViewOut } from '@/shared/api/sdk'
import { toGraphData } from '@/stores/graph'

const card = (id: string, parentId: string | null, isContainer = false) => ({
  id,
  name: id,
  handle: id,
  kind: 'aws_x',
  isContainer,
  parent: parentId ? { parentId } : null,
  ui: {
    position: { x: 10, y: 10 },
    absolutePosition: { x: 10, y: 10 },
    size: { width: 200, height: 72 },
    layout: {},
    color: null,
  },
})

const edge = (id: string, fromId: string, toId: string, extra = {}) => ({
  id,
  fromId,
  toId,
  intent: 'invokes',
  label: '',
  ...extra,
})

const page = (kind: PageKind, components: unknown[], connections: unknown[] = [], tree = false) =>
  ({
    page: { id: kind, title: kind, kind, tree },
    components,
    connections,
    viewport: {},
  }) as unknown as ViewOut

const graph = toGraphData({
  revision: 1,
  components: [
    { id: 'vpc', name: 'vpc', kind: 'aws_x', parentId: null, overrides: {} },
    { id: 'net', name: 'net', kind: 'aws_x', parentId: 'vpc', overrides: {} },
    { id: 'fn', name: 'fn', kind: 'aws_x', parentId: 'net', overrides: {} },
    { id: 'role', name: 'role', kind: 'aws_x', parentId: null, overrides: {} },
  ],
  connections: [
    { id: 'edg_1', fromId: 'fn', toId: 'role', intent: 'invokes', actions: [] },
    { id: 'edge_new', fromId: 'role', toId: 'fn', intent: 'invokes', actions: [] },
  ],
} as never)

const draw = (view: ViewOut, overrides = new Map<string, { x: number; y: number }>()) =>
  buildFlow({ view, display: graph, catalog: new Map(), overrides })

describe('drawing a page', () => {
  it('leaves out what the page filters, and draws only a new connection before the server does', () => {
    const m = draw(page('network', [card('fn', null), card('role', null)]))
    expect(m.nodes.map((n) => n.id).sort()).toEqual(['fn', 'role'])
    // edg_1 is committed and the page leaves it out; edge_new is still on its way.
    expect(m.edges.map((e) => e.id)).toEqual(['edge_new'])
  })

  it('draws a component that was just dropped on the page', () => {
    const m = draw(page('custom', []), new Map([['role', { x: 5, y: 6 }]]))
    expect(m.nodes.map((n) => [n.id, n.position])).toEqual([['role', { x: 5, y: 6 }]])
  })

  it('the main diagram still draws everything in the graph', () => {
    const m = draw(page('main', [card('vpc', null, true)]))
    expect(m.nodes).toHaveLength(4)
  })

  it('a tree page is flat, and its derived connections cannot be edited', () => {
    const m = draw(
      page(
        'iam',
        [card('fn', null), card('role', null)],
        [edge('derived:1', 'fn', 'role', { derived: true, step: 2 })],
        true,
      ),
    )
    expect(m.nodes.every((n) => n.parentId === undefined && n.type === 'resource')).toBe(true)
    const drawn = m.edges.find((e) => e.id === 'derived:1')
    expect(drawn).toMatchObject({ deletable: false, reconnectable: false })
    expect(drawn?.data).toMatchObject({ derived: true, step: 2 })
  })
})

describe('what a custom page lists', () => {
  it('a container brings what is inside it, and takes it away again', () => {
    expect([...insideOf(graph.components, ['vpc'])].sort()).toEqual(['fn', 'net'])
    const listed = withComponents(['role'], graph.components, ['vpc'])
    expect(listed.sort()).toEqual(['fn', 'net', 'role', 'vpc'])
    expect(withoutComponents(listed, graph.components, ['net'])).toEqual(['role', 'vpc'])
  })
})

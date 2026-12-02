import type { DiffOut, KindOut, VersionGraphOut, VersionOut } from '@/shared/api/sdk'

import {
  describeDiff,
  diffKinds,
  layoutVersionFlow,
  toGraphData,
  unionGraph,
} from '@/features/versions'

const created = '2026-12-01T10:00:00Z'

function version(seq: number): VersionOut {
  return {
    id: `ver_${seq}`,
    architectureId: 'arc_1',
    seq,
    label: `v${seq}`,
    parentVersionId: seq > 1 ? `ver_${seq - 1}` : null,
    changeSetId: `cs_${seq}`,
    graphRevision: seq,
    status: 'ready',
    message: 'canvas change set',
    graphHash: `hash${seq}xxxxxxxx`,
    createdBy: { type: 'user', id: 'usr_1', name: 'Ada', client: 'studio' },
    createdAt: created,
  }
}

function component(
  id: string,
  name: string,
  kind = 'aws_s3_bucket',
  parentId: string | null = null,
) {
  return {
    id,
    document: { kind, name, handle: name, parentId, lifecycle: 'active', overrides: {}, tags: {} },
  }
}

function edge(id: string, fromId: string, toId: string, intent = 'writes_to') {
  return { id, document: { fromId, toId, intent, actions: [], config: {}, lifecycle: 'active' } }
}

const catalog = new Map([
  [
    'aws_s3_bucket',
    {
      typeKey: 'aws_s3_bucket',
      displayName: 'S3 bucket',
      category: 'storage',
      isContainer: false,
      iconUrl: null,
      defaultSize: { width: 220, height: 76 },
    } as unknown as KindOut,
  ],
  [
    'aws_vpc',
    {
      typeKey: 'aws_vpc',
      displayName: 'VPC',
      category: 'network',
      isContainer: true,
      iconUrl: null,
      defaultSize: { width: 320, height: 200 },
    } as unknown as KindOut,
  ],
])

function toGraph(): VersionGraphOut {
  return {
    version: version(2),
    components: [
      component('cmp_vpc', 'orders-vpc', 'aws_vpc'),
      component('cmp_b', 'new-bucket', 'aws_s3_bucket', 'cmp_vpc'),
    ],
    connections: [edge('edg_1', 'cmp_b', 'cmp_vpc', 'uses_identity')],
  }
}

function fromGraph(): VersionGraphOut {
  return {
    version: version(1),
    components: [
      component('cmp_vpc', 'orders-vpc', 'aws_vpc'),
      component('cmp_a', 'old-bucket', 'aws_s3_bucket', 'cmp_vpc'),
    ],
    connections: [edge('edg_old', 'cmp_a', 'cmp_vpc')],
  }
}

const diff: DiffOut = {
  fromSeq: 1,
  toSeq: 2,
  components: {
    added: ['cmp_b'],
    changed: ['cmp_vpc'],
    removed: ['cmp_a'],
  },
  connections: {
    added: ['edg_1'],
    changed: [],
    removed: ['edg_old'],
  },
}

describe('version graph', () => {
  it('turns revision documents into the canvas graph', () => {
    const graph = toGraphData(toGraph())
    expect(graph.revision).toBe(2)
    expect(Object.keys(graph.components).sort()).toEqual(['cmp_b', 'cmp_vpc'])
    expect(graph.components.cmp_b?.parentId).toBe('cmp_vpc')
    expect(graph.components.cmp_b?.name).toBe('new-bucket')
    expect(graph.connections.edg_1?.fromId).toBe('cmp_b')
  })

  it('keeps removed nodes and edges as ghosts when both sides are present', () => {
    const union = unionGraph(toGraphData(toGraph()), toGraphData(fromGraph()), diff)
    expect(Object.keys(union.components).sort()).toEqual(['cmp_a', 'cmp_b', 'cmp_vpc'])
    expect(Object.keys(union.connections).sort()).toEqual(['edg_1', 'edg_old'])
    expect(diffKinds(diff).components.get('cmp_a')).toBe('removed')
    expect(diffKinds(diff).components.get('cmp_b')).toBe('added')
    expect(diffKinds(diff).connections.get('edg_1')).toBe('added')
  })

  it('describes components and connections with names from either side', () => {
    const described = describeDiff(diff, toGraphData(toGraph()), toGraphData(fromGraph()), catalog)
    expect(described.components.map((item) => [item.name, item.change])).toEqual([
      ['new-bucket', 'added'],
      ['orders-vpc', 'changed'],
      ['old-bucket', 'removed'],
    ])
    expect(described.connections.map((item) => [item.fromName, item.toName, item.change])).toEqual([
      ['new-bucket', 'orders-vpc', 'added'],
      ['old-bucket', 'orders-vpc', 'removed'],
    ])
  })

  it('lays the union out and tags every node and edge', async () => {
    const flow = await layoutVersionFlow({
      to: toGraphData(toGraph()),
      from: toGraphData(fromGraph()),
      diff,
      catalog,
    })
    expect(flow.nodes).toHaveLength(3)
    expect(flow.edges).toHaveLength(2)
    for (const node of flow.nodes) {
      expect(Number.isFinite(node.position.x)).toBe(true)
      expect(Number.isFinite(node.position.y)).toBe(true)
    }
    const byName = Object.fromEntries(flow.nodes.map((node) => [node.data.name, node]))
    expect(byName['new-bucket']?.data.diff).toBe('added')
    expect(byName['orders-vpc']?.data.diff).toBe('changed')
    expect(byName['old-bucket']?.data.diff).toBe('removed')
  })
})

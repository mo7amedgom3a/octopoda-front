import { describe, expect, it } from 'vitest'

import { ghostDiff, ghostModel, localizeOps, placeAdded } from '@/features/proposals'
import type { ViewOut } from '@/shared/api/sdk'
import { type GraphData, type PublicOp, toGraphData } from '@/stores/graph'

const c = (id: string, kind: string, extra: Record<string, unknown> = {}) => ({
  id,
  handle: id,
  name: id,
  kind,
  parentId: null,
  overrides: {},
  tags: {},
  ...extra,
})

function committed(): GraphData {
  return toGraphData({
    architectureId: 'arc_1',
    revision: 4,
    components: [
      c('cmp_fn', 'aws_lambda_function', { overrides: { timeout: 30 } }),
      c('cmp_old', 'aws_s3_bucket'),
      c('cmp_vpc', 'aws_vpc'),
    ],
    connections: [{ id: 'edg_1', fromId: 'cmp_old', toId: 'cmp_fn', intent: 'triggers' }],
  } as never)
}

/** The ops exactly as `GET /change-sets/{id}` returns them (captured from the live backend). */
const OPS: PublicOp[] = [
  {
    op: 'component.add',
    component: { id: null, tempId: 't1', handle: 'q', name: 'orders-queue', kind: 'aws_sqs_queue' },
  },
  { op: 'component.update', targetId: 'cmp_fn', path: '/overrides/timeout', value: 45 },
  { op: 'component.update', targetId: 'cmp_fn', path: '/overrides/memory_size', value: 1024 },
  {
    op: 'edge.add',
    edge: { id: null, tempId: 'e1', fromId: 't1', toId: 'cmp_fn', intent: 'triggers' },
  },
  { op: 'component.remove', targetId: 'cmp_old', cascade: 'edges' },
]

describe('proposal ghost diff', () => {
  it('names new things by tempId and rewrites references to them', () => {
    const ops = localizeOps(OPS)
    expect((ops[0]!.component as { id: string }).id).toBe('new:t1')
    expect(ops[3]!.edge).toMatchObject({ id: 'new-edge:e1', fromId: 'new:t1', toId: 'cmp_fn' })
    expect(ops[1]!.targetId).toBe('cmp_fn')
  })

  it('tags added, changed and removed on a copy, never the committed graph', () => {
    const base = committed()
    const before = structuredClone(base)
    const r = ghostDiff(base, OPS)
    if (!r.ok) throw new Error(r.reason)
    expect(base).toEqual(before)
    const d = r.diff
    expect(Object.fromEntries(d.components)).toEqual({
      'new:t1': 'added',
      cmp_old: 'removed',
      cmp_fn: 'changed',
    })
    // The removed bucket's edge goes with it (cascade), the new one is added.
    expect(Object.fromEntries(d.edges)).toEqual({ 'new-edge:e1': 'added', edg_1: 'removed' })
    // Removed things stay drawable.
    expect(d.union.components.cmp_old).toBeDefined()
    expect(d.union.connections.edg_1).toBeDefined()
    expect(d.componentChanges.find((x) => x.id === 'cmp_fn')!.fields).toEqual([
      { path: '/overrides/timeout', before: 30, after: 45 },
      { path: '/overrides/memory_size', before: undefined, after: 1024 },
    ])
    expect(d.edgeChanges.find((x) => x.kind === 'added')).toMatchObject({
      fromName: 'orders-queue',
      toName: 'cmp_fn',
      intent: 'triggers',
    })
  })

  it('drops edits that set the value already there', () => {
    const r = ghostDiff(committed(), [
      { op: 'component.update', targetId: 'cmp_fn', path: '/overrides/timeout', value: 30 },
    ])
    if (!r.ok) throw new Error(r.reason)
    expect(r.diff.components.size).toBe(0)
  })

  it('explains a proposal whose targets no longer exist instead of throwing', () => {
    const r = ghostDiff(committed(), [{ op: 'component.remove', targetId: 'cmp_gone' }])
    expect(r.ok).toBe(false)
  })

  it('places new things right of the diagram, children inside their new parent', () => {
    const r = ghostDiff(committed(), [
      { op: 'component.add', component: { tempId: 'v', handle: 'v', kind: 'aws_vpc' } },
      {
        op: 'component.add',
        component: { tempId: 'a', handle: 'a', kind: 'aws_lambda_function', parentId: 'v' },
      },
      {
        op: 'component.add',
        component: { tempId: 'b', handle: 'b', kind: 'aws_lambda_function', parentId: 'v' },
      },
      {
        op: 'component.add',
        component: { tempId: 'q', handle: 'q', kind: 'aws_sqs_queue' },
      },
    ])
    if (!r.ok) throw new Error(r.reason)
    const sizeOf = (kind: string) =>
      kind === 'aws_vpc'
        ? { width: 320, height: 200, isContainer: true }
        : { width: 220, height: 76, isContainer: false }
    const boxes = placeAdded(
      [{ x: 0, y: 10, width: 400, height: 300 }],
      r.diff.union,
      ['new:v', 'new:a', 'new:b', 'new:q'],
      sizeOf,
    )
    const v = boxes.get('new:v')!
    expect(v.x).toBe(496) // 400 + 96
    expect(v.y).toBe(10)
    // Two children side by side: the frame grows to hold them.
    expect(v.width).toBe(24 + 220 + 24 + 220 + 24)
    const a = boxes.get('new:a')!
    const b = boxes.get('new:b')!
    expect(a.x).toBeGreaterThanOrEqual(v.x)
    expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.width)
    expect(a.y).toBe(v.y + 48)
    // The next top-level thing goes below the new VPC.
    expect(boxes.get('new:q')!.y).toBe(v.y + v.height + 24)
  })

  it('builds React Flow nodes with diff tags and colored arrows', () => {
    const r = ghostDiff(committed(), OPS)
    if (!r.ok) throw new Error(r.reason)
    const view = {
      architectureId: 'arc_1',
      viewId: 'default',
      revision: 4,
      components: ['cmp_fn', 'cmp_old', 'cmp_vpc'].map((id, i) => ({
        id,
        kind: 'aws_s3_bucket',
        name: id,
        isContainer: false,
        parent: null,
        iconUrl: null,
        ui: {
          absolutePosition: { x: i * 300, y: 0 },
          position: { x: i * 300, y: 0 },
          size: { width: 220, height: 76 },
          layout: {},
        },
      })),
      connections: [{ id: 'edg_1', fromId: 'cmp_old', toId: 'cmp_fn', intent: 'triggers' }],
    } as unknown as ViewOut
    const { nodes, edges } = ghostModel(view, new Map(), r.diff)
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
    expect(byId['new:t1']!.data.diff).toBe('added')
    expect(byId['new:t1']!.position.x).toBe(2 * 300 + 220 + 96)
    expect(byId.cmp_old!.data.diff).toBe('removed')
    expect(byId.cmp_fn!.data.diff).toBe('changed')
    expect(byId.cmp_vpc!.data.diff).toBeUndefined()
    expect(nodes.every((n) => !n.data.pending && n.draggable === false)).toBe(true)
    expect(edges.map((e) => [e.id, e.data?.diff])).toEqual([
      ['edg_1', 'removed'],
      ['new-edge:e1', 'added'],
    ])
  })
})

import { describe, expect, it } from 'vitest'

import { buildPreview, costLines, topFindings, unmapped } from './preview'

const ops = [
  { op: 'component.add', component: { tempId: 'c0', handle: 'vpc', kind: 'vpc' } },
  {
    op: 'component.add',
    component: {
      tempId: 'c1',
      handle: 'subnet_a',
      name: 'private-a',
      kind: 'subnet',
      parentId: 'c0',
    },
  },
  {
    op: 'component.add',
    component: { tempId: 'c2', handle: 'orphan', kind: 'x', parentId: 'nope' },
  },
  { op: 'edge.add', edge: { tempId: 'e0', fromId: 'c1', toId: 'c2', intent: 'network' } },
  { op: 'edge.add', edge: { tempId: 'e1', fromId: 'c1', toId: 'missing' } },
  { op: 'component.update', component: {} },
]

describe('buildPreview', () => {
  it('nests components under their parent and maps edges to handles', () => {
    const preview = buildPreview(ops)
    expect(preview.count).toBe(3)
    expect(preview.roots.map((r) => r.handle)).toEqual(['vpc', 'orphan'])
    expect(preview.roots[0]!.children.map((c) => c.name)).toEqual(['private-a'])
    expect(preview.edges).toEqual([{ from: 'subnet_a', to: 'orphan', intent: 'network' }])
  })

  it('ignores malformed ops', () => {
    expect(buildPreview([{ op: 'component.add' }, { op: 'edge.add', edge: 'x' }])).toEqual({
      roots: [],
      edges: [],
      count: 0,
    })
  })
})

describe('evidence readers', () => {
  const evidence = {
    estimate: { byComponent: { nat: 3200, eks: 7300, free: 0 } },
    findings: {
      status: 'succeeded',
      top: [
        { ruleId: 'CKV_AWS_1', severity: 'high', title: 'Public endpoint', component: 'eks' },
        {},
      ],
    },
    unmapped: [{ address: 'helm_release.karpenter', type: 'helm_release' }, 'kubectl_manifest.x'],
  }

  it('sorts cost lines and drops zero', () => {
    expect(costLines(evidence)).toEqual([
      { handle: 'eks', cents: 7300 },
      { handle: 'nat', cents: 3200 },
    ])
    expect(costLines({})).toEqual([])
  })

  it('reads the top findings and the unmapped resources', () => {
    expect(topFindings(evidence)).toEqual([
      {
        ruleId: 'CKV_AWS_1',
        severity: 'high',
        title: 'Public endpoint',
        tool: null,
        component: 'eks',
      },
    ])
    expect(unmapped(evidence)).toEqual(['helm_release.karpenter', 'kubectl_manifest.x'])
  })
})

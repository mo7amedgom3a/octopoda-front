import { foldOther } from '@/components/charts'
import { formatCentsShort } from '@/components/data'
import { byCategory, byComponent } from '@/features/evidence'
import {
  architectureIdFromPath,
  architectureNav,
  isCanvasPath,
  ORG_NAV,
} from '@/features/navigation'

describe('navigation', () => {
  it('finds the architecture in studio paths only', () => {
    expect(architectureIdFromPath('/architectures/arc_1')).toBe('arc_1')
    expect(architectureIdFromPath('/architectures/arc_1/versions')).toBe('arc_1')
    expect(architectureIdFromPath('/architectures')).toBeNull()
    expect(architectureIdFromPath('/architectures/')).toBeNull()
    expect(architectureIdFromPath('/projects/prj_1')).toBeNull()
  })

  it('collapses on the canvas and the .octo split only', () => {
    expect(isCanvasPath('/architectures/arc_1')).toBe(true)
    expect(isCanvasPath('/architectures/arc_1/')).toBe(true)
    expect(isCanvasPath('/architectures/arc_1/code')).toBe(true)
    expect(isCanvasPath('/architectures/arc_1/versions')).toBe(false)
    expect(isCanvasPath('/architectures')).toBe(false)
  })

  it('lists every studio page once, with unique paths', () => {
    const items = architectureNav(() => null).flatMap((g) => g.items)
    expect(items.map((i) => i.label)).toEqual([
      'Overview',
      'Canvas',
      '.octo',
      'Terraform',
      'Proposals',
      'Versions',
      'Security',
      'Cost',
      'Imports',
      'Terminal',
      'Sync health',
      'Git',
      'Agent',
    ])
    expect(new Set(items.map((i) => i.to)).size).toBe(items.length)
    const org = ORG_NAV.flatMap((g) => g.items)
    expect(org.find((i) => i.label === 'Activity')?.requires).toBe('audit')
  })
})

describe('cost breakdown', () => {
  const lines = [
    { componentId: 'cmp_a', label: 'api', category: 'compute', monthlyCents: 1000 },
    { componentId: 'cmp_a', label: 'api requests', category: 'compute', monthlyCents: 500 },
    { componentId: 'cmp_b', label: 'db', category: 'data', monthlyCents: 3000 },
    { componentId: null, label: 'Data transfer', category: 'transfer', monthlyCents: 200 },
  ]

  it('sums by category, largest first', () => {
    expect(byCategory(lines)).toEqual([
      { key: 'data', label: 'Data', value: 3000 },
      { key: 'compute', label: 'Compute', value: 1500 },
      { key: 'transfer', label: 'Data transfer', value: 200 },
    ])
  })

  it('sums a component across its lines; shared lines keep their label', () => {
    expect(byComponent(lines).map((s) => [s.label, s.value])).toEqual([
      ['db', 3000],
      ['api', 1500],
      ['Data transfer', 200],
    ])
  })

  it('folds the tail into Other and drops zero rows', () => {
    const items = [5, 4, 3, 2, 1, 0].map((v) => ({ key: `k${v}`, label: `L${v}`, value: v }))
    const folded = foldOther(items, 3)
    expect(folded.map((i) => [i.label, i.value])).toEqual([
      ['L5', 5],
      ['L4', 4],
      ['Other (3)', 6],
    ])
  })

  it('compacts headline money above $10k', () => {
    expect(formatCentsShort(18420)).toBe('$184.20')
    expect(formatCentsShort(1842000)).toBe('$18.4K')
  })
})

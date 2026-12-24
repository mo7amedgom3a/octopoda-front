import { toCategory } from '@/components/data/categories'

describe('palette categories', () => {
  it('routes Wave 2 data and analytics services to the intended groups', () => {
    expect(toCategory('databases')).toBe('data')
    expect(toCategory('storage')).toBe('data')
    expect(toCategory('analytics')).toBe('analytics')
    expect(toCategory('containers')).toBe('compute')
    expect(toCategory('artificial-intelligence')).toBe('ai')
  })
})

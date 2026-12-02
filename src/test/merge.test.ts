import { merge3 } from '@/features/dsl-editor'

const base = [
  'architecture a',
  '',
  'sqs q1 x=1',
  'vpc main',
  '  subnet s1',
  'lambda f memory_size=128',
].join('\n')

describe('merge3', () => {
  it('keeps both sides when they touch different lines', () => {
    const mine = base.replace('memory_size=128', 'memory_size=1024')
    const theirs = base + '\nsqs dlq message_retention_seconds=1209600'
    const r = merge3(base, mine, theirs)
    expect(r.conflicts).toEqual([])
    expect(r.mine).toBe(mine + '\nsqs dlq message_retention_seconds=1209600')
    expect(r.mine).toBe(r.theirs)
  })

  it('does not resurrect lines they removed or drop lines they added', () => {
    const mine = base + '\ns3 bucket-a'
    const theirs = base.replace('sqs q1 x=1\n', '')
    const r = merge3(base, mine, theirs)
    expect(r.conflicts).toEqual([])
    expect(r.mine).not.toContain('sqs q1')
    expect(r.mine).toContain('s3 bucket-a')
  })

  it('reports a conflict when both changed the same line, with both resolutions', () => {
    const mine = base.replace('x=1', 'x=2')
    const theirs = base.replace('x=1', 'x=3')
    const r = merge3(base, mine, theirs)
    expect(r.conflicts).toHaveLength(1)
    expect(r.conflicts[0]).toMatchObject({ line: 3, mine: ['sqs q1 x=2'], theirs: ['sqs q1 x=3'] })
    expect(r.mine).toContain('x=2')
    expect(r.theirs).toContain('x=3')
  })

  it('combines additions made at the same place by both sides', () => {
    const mine = base + '\ns3 a'
    const theirs = base + '\ns3 b'
    expect(merge3(base, mine, theirs)).toMatchObject({ conflicts: [], mine: base + '\ns3 a\ns3 b' })
  })

  it('treats identical edits on both sides as clean', () => {
    const both = base.replace('x=1', 'x=9')
    expect(merge3(base, both, both)).toMatchObject({ conflicts: [], mine: both })
  })
})

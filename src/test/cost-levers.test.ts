import type { LeverOut } from '@/shared/api/sdk'

import {
  changeCount,
  leverText,
  sameValue,
  sliderScale,
  toLeverValue,
} from '@/features/cost-explorer'

function lever(over: Partial<LeverOut>): LeverOut {
  return {
    key: 'x',
    label: 'X',
    kind: 'number',
    source: 'config',
    unit: '',
    current: 0,
    isSet: false,
    default: 0,
    min: 0,
    max: null,
    step: null,
    logScale: false,
    options: [],
    ...over,
  } as LeverOut
}

describe('cost levers', () => {
  it('writes values for people', () => {
    expect(leverText({ kind: 'number', unit: 'requests' }, 5_000_000)).toBe('5M requests')
    expect(leverText({ kind: 'int', unit: '' }, 3)).toBe('3')
    expect(leverText({ kind: 'bool', unit: '' }, true)).toBe('On')
    expect(leverText({ kind: 'enum', unit: '' }, 't3.micro')).toBe('t3.micro')
  })

  it('compares the API number and string forms', () => {
    expect(sameValue('1024', 1024)).toBe(true)
    expect(sameValue(true, 1)).toBe(false)
  })

  it('scales a log slider around the saved value, not the hard limit', () => {
    const requests = lever({ logScale: true, max: 1e10 })
    const scale = sliderScale(requests, 5e6, 5e6)
    expect(scale.toPosition(5e6)).toBe(500)
    expect(scale.toValue(0)).toBe(50_000)
    expect(scale.toValue(1000)).toBe(500_000_000)
  })

  it('keeps the track still while the value is dragged', () => {
    const requests = lever({ logScale: true, max: 1e10 })
    const before = sliderScale(requests, 5e6, 5e6)
    const after = sliderScale(requests, 2e7, 5e6)
    expect(after.toPosition(5e6)).toBe(before.toPosition(5e6))
  })

  it('reaches ten times the saved count on a linear slider', () => {
    const count = lever({ kind: 'int', max: 1000, step: 1 })
    const scale = sliderScale(count, 3, 1)
    expect(scale.max).toBe(10)
    expect(scale.toValue(3.4)).toBe(3)
  })

  it('sends numbers as numbers and options as text', () => {
    expect(toLeverValue(lever({ kind: 'int' }), '3.6')).toBe(4)
    expect(toLeverValue(lever({ kind: 'enum' }), 't3.small')).toBe('t3.small')
  })

  it('counts changed levers across services and the workload', () => {
    expect(
      changeCount({
        services: { a: { count: 2, size: 3 } },
        global: { egress_gb: 9 },
        focus: null,
      }),
    ).toBe(3)
  })
})

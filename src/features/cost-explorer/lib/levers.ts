import type { LeverOut } from '@/shared/api/sdk'

import type { LeverValue } from '../store'

/** A lever's value for display: `1,200,000 requests`, `db.t3.medium`, `On`. */
export function leverText(lever: Pick<LeverOut, 'kind' | 'unit'>, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off'
  if (value === null || value === undefined || value === '') return '—'
  if (lever.kind === 'enum') return String(value)
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  const number = new Intl.NumberFormat('en-US', {
    notation: Math.abs(n) >= 100_000 ? 'compact' : 'standard',
    maximumFractionDigits: n < 10 ? 2 : 0,
  }).format(n)
  return lever.unit ? `${number} ${lever.unit}` : number
}

/** Values compare equal across the API's number/string forms (Fargate memory is `"1024"`). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a === 'boolean' || typeof b === 'boolean') return false
  const na = Number(a)
  const nb = Number(b)
  return Number.isFinite(na) && Number.isFinite(nb) && na === nb
}

/** How far either side of the saved value a log slider reaches. */
const LOG_WINDOW = 100

/**
 * Slider geometry for an amount lever. Log levers (requests, storage) span the saved value ÷100 to
 * ×100 inside the lever's bounds, widened to include the current value; anchoring on the saved
 * value keeps the track still while it is dragged.
 */
export function sliderScale(lever: LeverOut, current: number, anchor: number = current) {
  const step = lever.step ?? (lever.kind === 'int' ? 1 : 0)
  const min = lever.min ?? 0
  const base = anchor > 0 ? anchor : current > 0 ? current : 1
  if (lever.logScale) {
    const floor = Math.max(min, 1e-3)
    const ceiling = lever.max ?? Number.POSITIVE_INFINITY
    const low = Math.min(Math.max(floor, base / LOG_WINDOW), current > 0 ? current : Infinity)
    const high = Math.max(Math.min(ceiling, Math.max(base * LOG_WINDOW, 10)), current)
    const lo = Math.log10(low)
    const hi = Math.log10(Math.max(high, low * 10))
    const toValue = (position: number) => {
      const raw = 10 ** (lo + ((hi - lo) * position) / 1000)
      return snap(roundNice(raw), step, min, lever.max ?? Number.POSITIVE_INFINITY, lever.kind)
    }
    const toPosition = (value: number) =>
      value <= 0 ? 0 : Math.max(0, Math.round(((Math.log10(value) - lo) / (hi - lo)) * 1000))
    return { min: 0, max: 1000, step: 1, toValue, toPosition }
  }
  // Counts and sizes: up to ten times the saved value (at least 10), not the lever's hard limit;
  // the number field still takes anything within the limit.
  const reach = Math.max(base * 10, 10, current, min + 1)
  const max = lever.max === null || lever.max === undefined ? reach : Math.min(lever.max, reach)
  return {
    min,
    max,
    step: step || (max - min) / 100,
    toValue: (position: number) => snap(position, step, min, max, lever.kind),
    toPosition: (value: number) => value,
  }
}

function roundNice(value: number): number {
  if (value <= 0) return value
  const magnitude = 10 ** (Math.floor(Math.log10(value)) - 1)
  return Math.round(value / magnitude) * magnitude
}

function snap(value: number, step: number, min: number, max: number, kind: string): number {
  let v = step ? Math.round(value / step) * step : value
  v = Math.min(max, Math.max(min, v))
  return kind === 'int' ? Math.round(v) : Number(v.toFixed(6))
}

/** The value to send for a lever control (enum stays text; numbers stay numbers). */
export function toLeverValue(lever: LeverOut, raw: LeverValue): LeverValue {
  if (lever.kind === 'bool') return Boolean(raw)
  if (lever.kind === 'enum') return String(raw)
  const n = Number(raw)
  return lever.kind === 'int' ? Math.round(n) : n
}

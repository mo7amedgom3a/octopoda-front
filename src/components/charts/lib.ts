import type { SeverityLevel } from '@/components/status/styles'

export interface BreakdownItem {
  key: string
  label: string
  value: number
  /** Optional click target, e.g. drill into an architecture. */
  onSelect?: () => void
}

export const SEVERITY_ORDER: SeverityLevel[] = ['critical', 'high', 'medium', 'low', 'info']

export type SeverityCounts = Partial<Record<SeverityLevel, number>>

/** Sort descending and fold the tail past `limit` into one "Other" row. */
export function foldOther(items: BreakdownItem[], limit: number): BreakdownItem[] {
  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value)
  if (sorted.length <= limit) return sorted
  const head = sorted.slice(0, limit - 1)
  const rest = sorted.slice(limit - 1)
  return [
    ...head,
    {
      key: '__other',
      label: `Other (${rest.length})`,
      value: rest.reduce((sum, r) => sum + r.value, 0),
    },
  ]
}

import type { EstimateLineOut } from '@/shared/api/sdk'

export interface CostSlice {
  key: string
  label: string
  value: number
}

const CATEGORY_LABEL: Record<string, string> = {
  compute: 'Compute',
  data: 'Data',
  storage: 'Storage',
  network: 'Network',
  messaging: 'Messaging',
  security: 'Security',
  observability: 'Observability',
  transfer: 'Data transfer',
}

export function categoryLabel(category: string): string {
  return (
    CATEGORY_LABEL[category] ??
    (category ? category[0]!.toUpperCase() + category.slice(1).replace(/[_-]/g, ' ') : 'Other')
  )
}

/** Sum line items by category, largest first. */
export function byCategory(
  lines: Pick<EstimateLineOut, 'category' | 'monthlyCents'>[],
): CostSlice[] {
  const sums = new Map<string, number>()
  for (const line of lines) {
    const key = line.category || 'other'
    sums.set(key, (sums.get(key) ?? 0) + line.monthlyCents)
  }
  return [...sums]
    .map(([key, value]) => ({ key, label: categoryLabel(key), value }))
    .sort((a, b) => b.value - a.value)
}

/**
 * Sum line items per component (a component can have several lines: compute + requests + storage).
 * Lines without a component (shared, unallocated) group under their label.
 */
export function byComponent(
  lines: Pick<EstimateLineOut, 'componentId' | 'label' | 'monthlyCents'>[],
): CostSlice[] {
  const sums = new Map<string, CostSlice>()
  for (const line of lines) {
    const key = line.componentId ?? `label:${line.label}`
    const prev = sums.get(key)
    if (prev) prev.value += line.monthlyCents
    else sums.set(key, { key, label: line.label, value: line.monthlyCents })
  }
  return [...sums.values()].sort((a, b) => b.value - a.value)
}

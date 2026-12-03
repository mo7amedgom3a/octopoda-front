import type { CostStatus, SeverityCountsOut } from '@/shared/api/sdk'

export const COST_STATUS_LABEL: Record<CostStatus, string> = {
  priced: 'Priced',
  not_scanned: 'Not scanned',
  unsupported_region: 'No prices for region',
  unsupported_provider: 'Provider not priced',
  no_estimate: 'No estimate',
}

export function urgentCount(f: SeverityCountsOut): number {
  return (f.critical ?? 0) + (f.high ?? 0)
}

/** "workspace.create" → "Workspace create"; audit actions are dotted ids. */
export function actionLabel(action: string): string {
  const words = action.replace(/[._]/g, ' ').trim()
  return words ? words[0]!.toUpperCase() + words.slice(1) : action
}

export const ENVIRONMENTS = ['prod', 'staging', 'dev', 'other'] as const

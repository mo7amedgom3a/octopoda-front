import { CostValue } from '@/components/data'
import { errorMessage } from '@/components/feedback'
import type { AppModulesEvidenceApiSchemasEstimateOut } from '@/shared/api/sdk'

import { isUnpricedRegion } from '../lib/presentation'

/** One line on the Security page: the version's saved monthly estimate, with details on Cost. */
export function CostSummaryLine({
  estimate,
  error,
}: {
  estimate: AppModulesEvidenceApiSchemasEstimateOut | null | undefined
  error: unknown
}) {
  if (error) {
    return (
      <p className="text-ink-3 text-sm">
        {isUnpricedRegion(error) ? 'No prices for this region.' : errorMessage(error)}
      </p>
    )
  }
  if (estimate === undefined) return <p className="text-ink-3 text-sm">Loading…</p>
  if (!estimate) return <p className="text-ink-3 text-sm">No estimate yet. A scan saves one.</p>
  return (
    <p className="text-sm">
      <CostValue cents={estimate.totalCents} currency={estimate.currency} className="font-medium" />{' '}
      <span className="text-ink-3">
        estimated for this version · {estimate.lines.length} line items
      </span>
    </p>
  )
}

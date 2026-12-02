import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { CostDelta } from '@/components/data'
import { DiffChip } from '@/components/status'
import { isApiError } from '@/shared/api/errors'
import type { ProposalOut } from '@/shared/api/sdk'

import { proposalImpactQuery } from '../api/queries'
import { diffCounts } from '../lib/source'
import { ImpactLineView } from './ImpactLineView'

/**
 * One line before Accept (README §2): `+3 ~1 −0 · +$12.40/mo · findings need a scan`.
 * Cost and findings are best-effort: when they can't be worked out we say why, in plain words.
 */
export function ImpactLine({ proposal }: { proposal: ProposalOut }) {
  const impact = useQuery({
    ...proposalImpactQuery(proposal.id),
    enabled: proposal.status === 'open',
  })
  const cost: ReactNode = (() => {
    if (proposal.status !== 'open') return null
    if (impact.isLoading) return <span className="text-ink-4">Pricing…</span>
    if (impact.data) return <CostDelta cents={impact.data.costDeltaCents} />
    if (isApiError(impact.error) && impact.error.code === 'OCTO_COST_UNSUPPORTED_REGION') {
      const regions = (impact.error.details?.regions as string[] | undefined)?.join(', ')
      return <span className="text-ink-3">No prices for {regions ?? 'this region'}</span>
    }
    return impact.error ? <span className="text-ink-3">Cost unavailable</span> : null
  })()
  const findings =
    proposal.status !== 'open' || !impact.data
      ? null
      : impact.data.findingsDelta != null
        ? `${impact.data.findingsDelta > 0 ? '+' : ''}${impact.data.findingsDelta} findings`
        : impact.data.findingsDeltaStatus === 'requires_scan'
          ? 'Findings need a scan'
          : null
  return (
    <ImpactLineView diff={<DiffChip {...diffCounts(proposal)} />} cost={cost} findings={findings} />
  )
}

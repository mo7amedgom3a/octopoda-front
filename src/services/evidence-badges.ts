/**
 * Evidence badges for the canvas (FE-08). The view model carries no evidence, so the canvas reads
 * the latest completed run's findings and the latest estimate and folds them per component id.
 *
 * Lives in `services/` (not the evidence feature) so the canvas can use it without importing a
 * feature: features depend on services, never the other way round.
 */
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { NodeBadge } from '@/canvas/model'
import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import {
  getEstimateV1ArchitecturesArchitectureEstimateGet,
  listFindingsV1ArchitecturesArchitectureFindingsGet,
  unwrap,
} from '@/shared/api/sdk'
import type {
  AppModulesEvidenceApiSchemasEstimateOut,
  FindingOut,
} from '@/shared/api/sdk'

const RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }

/** Worst open severity first, then the count; cost is the sum of the version's lines. */
export function buildEvidenceBadges(
  findings: readonly FindingOut[],
  estimate: AppModulesEvidenceApiSchemasEstimateOut | null | undefined,
): ReadonlyMap<string, NodeBadge> {
  const badges = new Map<string, NodeBadge>()
  const badge = (id: string): NodeBadge => {
    const existing = badges.get(id)
    if (existing) return existing
    const created: NodeBadge = { severity: null, findings: 0, costCents: null }
    badges.set(id, created)
    return created
  }

  for (const finding of findings) {
    if (!finding.componentId) continue
    const item = badge(finding.componentId)
    item.findings += 1
    if (
      item.severity === null ||
      (RANK[finding.severity] ?? 99) < (RANK[item.severity] ?? 99)
    ) {
      item.severity = finding.severity
    }
  }

  for (const line of estimate?.lines ?? []) {
    if (!line.componentId) continue
    const item = badge(line.componentId)
    item.costCents = (item.costCents ?? 0) + line.monthlyCents
  }

  return badges
}

/** The latest completed run's evidence, for the canvas. Cached under the evidence keys. */
export function useEvidenceBadges(architectureId: string): ReadonlyMap<string, NodeBadge> {
  const findings = useQuery({
    queryKey: keys.findings(architectureId, { version: null, severity: null }),
    queryFn: () =>
      unwrap(
        listFindingsV1ArchitecturesArchitectureFindingsGet({
          path: { architecture: architectureId },
          query: { limit: 100 },
          throwOnError: true,
        }),
      ),
    enabled: Boolean(architectureId),
    staleTime: 30_000,
  })

  const estimate = useQuery({
    queryKey: keys.estimate(architectureId),
    queryFn: async () => {
      try {
        return await unwrap(
          getEstimateV1ArchitecturesArchitectureEstimateGet({
            path: { architecture: architectureId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.isNotFound) return null
        throw error
      }
    },
    enabled: Boolean(architectureId),
    staleTime: 30_000,
  })

  return useMemo(
    () => buildEvidenceBadges(findings.data?.data ?? [], estimate.data),
    [findings.data, estimate.data],
  )
}

import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'

import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import {
  estimateArchitectureV1ArchitecturesArchitectureCostEstimatePost,
  quickChecksV1ArchitecturesArchitectureChecksGet,
  getEstimateV1ArchitecturesArchitectureEstimateGet,
  getFindingV1FindingsFindingGet,
  getRunV1RunsRunGet,
  getScanPolicyV1ProjectsProjectScanPolicyGet,
  listFindingsV1ArchitecturesArchitectureFindingsGet,
  listModelsV1CostModelsGet,
  listProfilesV1CostProfilesGet,
  listVersionsV1ArchitecturesArchitectureVersionsGet,
  unwrap,
} from '@/shared/api/sdk'
import type { Severity } from '@/shared/api/sdk'

/** The API's page cap (`Query(le=100)`); one page is the table's working set. */
export const FINDINGS_PAGE_SIZE = 100

export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const
export type SeverityValue = (typeof SEVERITIES)[number]

export function isSeverity(value: unknown): value is SeverityValue {
  return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value)
}

export const versionsQuery = (architectureId: string) =>
  queryOptions({
    queryKey: keys.versions(architectureId),
    queryFn: async () =>
      (
        await unwrap(
          listVersionsV1ArchitecturesArchitectureVersionsGet({
            path: { architecture: architectureId },
            query: { limit: 100 },
            throwOnError: true,
          }),
        )
      ).data,
  })

/**
 * Findings for one version, filtered by severity on the server. Cursor-paged: the table loads more,
 * never re-sorts locally. `versionId` is always set here; the latest-run variant is below.
 */
export const findingsQuery = (
  architectureId: string,
  versionId: string,
  severity: SeverityValue | undefined,
) =>
  infiniteQueryOptions({
    queryKey: keys.findings(architectureId, { version: versionId, severity: severity ?? null }),
    queryFn: ({ pageParam }) =>
      unwrap(
        listFindingsV1ArchitecturesArchitectureFindingsGet({
          path: { architecture: architectureId },
          query: {
            version: versionId,
            severity: severity as Severity | undefined,
            cursor: pageParam,
            limit: FINDINGS_PAGE_SIZE,
          },
          throwOnError: true,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

export const findingQuery = (findingId: string) =>
  queryOptions({
    queryKey: keys.finding(findingId),
    queryFn: () =>
      unwrap(getFindingV1FindingsFindingGet({ path: { finding: findingId }, throwOnError: true })),
  })

/** `null` when the version has no estimate yet (404): "not scanned" is an answer, not an error. */
export const estimateQuery = (architectureId: string, versionId: string | undefined) =>
  queryOptions({
    queryKey: keys.estimate(architectureId, versionId ?? 'latest'),
    queryFn: async () => {
      try {
        return await unwrap(
          getEstimateV1ArchitecturesArchitectureEstimateGet({
            path: { architecture: architectureId },
            query: { version: versionId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.isNotFound) return null
        throw error
      }
    },
  })

export const runQuery = (runId: string) =>
  queryOptions({
    queryKey: keys.run(runId),
    queryFn: () => unwrap(getRunV1RunsRunGet({ path: { run: runId }, throwOnError: true })),
  })

export const profilesQuery = () =>
  queryOptions({
    queryKey: keys.costProfiles(),
    queryFn: () => unwrap(listProfilesV1CostProfilesGet({ throwOnError: true })),
    staleTime: 5 * 60_000,
  })

export const modelsQuery = () =>
  queryOptions({
    queryKey: keys.costModels(),
    queryFn: () => unwrap(listModelsV1CostModelsGet({ throwOnError: true })),
    staleTime: 60 * 60_000,
  })

export const scanPolicyQuery = (projectId: string) =>
  queryOptions({
    queryKey: keys.scanPolicy(projectId),
    queryFn: () =>
      unwrap(
        getScanPolicyV1ProjectsProjectScanPolicyGet({
          path: { project: projectId },
          throwOnError: true,
        }),
      ),
  })

/**
 * The live graph priced now (`POST …/cost-estimate`, nothing stored). `graph.patched` invalidates
 * it, so adding a service moves the number at once; the saved estimate waits for the next scan.
 * `null` when the region has no prices (the page explains that instead of erroring).
 */
export const liveCostQuery = (architectureId: string) =>
  queryOptions({
    queryKey: keys.liveCost(architectureId),
    queryFn: async () => {
      try {
        return await unwrap(
          estimateArchitectureV1ArchitecturesArchitectureCostEstimatePost({
            path: { architecture: architectureId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && (error.code === 'OCTO_COST_UNSUPPORTED_REGION' || error.status === 422)) {
          return null
        }
        throw error
      }
    },
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

/** Instant security rules on the live graph (or a proposal's graph); refreshed on every change. */
export const quickChecksQuery = (architectureId: string, proposalId?: string) =>
  queryOptions({
    queryKey: keys.quickChecks(architectureId, proposalId),
    queryFn: () =>
      unwrap(
        quickChecksV1ArchitecturesArchitectureChecksGet({
          path: { architecture: architectureId },
          query: proposalId ? { proposal: proposalId } : {},
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

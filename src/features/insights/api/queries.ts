import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getCostHistoryV1ArchitecturesArchitectureCostHistoryGet,
  getOrgCostSummaryV1OrgsOrgCostSummaryGet,
  getOrgOverviewV1OrgsOrgOverviewGet,
  getOrgSecuritySummaryV1OrgsOrgSecuritySummaryGet,
  listAuditEventsV1OrgsOrgAuditGet,
  listOrgArchitecturesV1OrgsOrgArchitecturesGet,
  unwrap,
} from '@/shared/api/sdk'

/** Org summaries are aggregates; a little staleness is fine and saves the server. */
const STALE = 30_000

export const orgOverviewQuery = (org: string) =>
  queryOptions({
    queryKey: keys.orgOverview(org),
    queryFn: () =>
      unwrap(getOrgOverviewV1OrgsOrgOverviewGet({ path: { org }, throwOnError: true })),
    staleTime: STALE,
  })

export interface OrgArchitectureFilters {
  projectId?: string
  environment?: string
  region?: string
}

export const orgArchitecturesQuery = (org: string, filters: OrgArchitectureFilters = {}) =>
  queryOptions({
    queryKey: keys.orgArchitectures(org, { ...filters }),
    queryFn: async () =>
      (
        await unwrap(
          listOrgArchitecturesV1OrgsOrgArchitecturesGet({
            path: { org },
            query: {
              projectId: filters.projectId,
              environment: filters.environment as never,
              region: filters.region,
            },
            throwOnError: true,
          }),
        )
      ).data,
    staleTime: STALE,
  })

export const orgCostQuery = (org: string) =>
  queryOptions({
    queryKey: keys.orgCost(org),
    queryFn: () =>
      unwrap(getOrgCostSummaryV1OrgsOrgCostSummaryGet({ path: { org }, throwOnError: true })),
    staleTime: STALE,
  })

export const orgSecurityQuery = (org: string) =>
  queryOptions({
    queryKey: keys.orgSecurity(org),
    queryFn: () =>
      unwrap(
        getOrgSecuritySummaryV1OrgsOrgSecuritySummaryGet({ path: { org }, throwOnError: true }),
      ),
    staleTime: STALE,
  })

/** Saved monthly estimate per version, oldest first (null where a version has none). */
export const costHistoryQuery = (architectureId: string, limit = 20) =>
  queryOptions({
    queryKey: keys.costHistory(architectureId, limit),
    queryFn: () =>
      unwrap(
        getCostHistoryV1ArchitecturesArchitectureCostHistoryGet({
          path: { architecture: architectureId },
          query: { limit },
          throwOnError: true,
        }),
      ),
  })

export interface AuditFilters {
  projectId?: string
  actor?: string
  action?: string
}

export const auditQuery = (org: string, filters: AuditFilters = {}) =>
  infiniteQueryOptions({
    queryKey: keys.audit(org, { ...filters }),
    queryFn: ({ pageParam }) =>
      unwrap(
        listAuditEventsV1OrgsOrgAuditGet({
          path: { org },
          query: { ...filters, cursor: pageParam, limit: 50 },
          throwOnError: true,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

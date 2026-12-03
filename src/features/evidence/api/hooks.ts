import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import {
  estimateQuery,
  findingQuery,
  findingsQuery,
  modelsQuery,
  profilesQuery,
  runQuery,
  scanPolicyQuery,
  type SeverityValue,
  versionsQuery,
} from './queries'

export function useVersions(architectureId: string) {
  return useQuery({ ...versionsQuery(architectureId), enabled: architectureId.length > 0 })
}

export function useFindings(
  architectureId: string,
  versionId: string | null | undefined,
  severity: SeverityValue | undefined,
) {
  return useInfiniteQuery({
    ...findingsQuery(architectureId, versionId ?? '', severity),
    enabled: Boolean(versionId),
  })
}

export function useFinding(findingId: string | null | undefined) {
  return useQuery({
    ...findingQuery(findingId ?? ''),
    enabled: Boolean(findingId),
  })
}

export function useEstimate(architectureId: string, versionId: string | null | undefined) {
  return useQuery({
    ...estimateQuery(architectureId, versionId ?? undefined),
    enabled: Boolean(versionId),
  })
}

/**
 * A run's status and steps. No polling: `job.progress` and `run.finished` invalidate this key
 * (services/realtime.service.ts), which is how the steps appear live.
 */
export function useRun(runId: string | null | undefined) {
  return useQuery({
    ...runQuery(runId ?? ''),
    enabled: Boolean(runId),
  })
}

export function useProfiles() {
  return useQuery(profilesQuery())
}

export function useModels() {
  return useQuery(modelsQuery())
}

export function useScanPolicy(projectId: string | undefined) {
  return useQuery({
    ...scanPolicyQuery(projectId ?? ''),
    enabled: Boolean(projectId),
  })
}

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import {
  estimateArchitectureV1ArchitecturesArchitectureCostEstimatePost,
  fixFindingV1FindingsFindingFixPost,
  putScanPolicyV1ProjectsProjectScanPolicyPut,
  revokeWaiverV1FindingsFindingWaiverDelete,
  startRunV1ArchitecturesArchitectureVersionsVersionRunsPost,
  waiveFindingV1FindingsFindingWaivePost,
  unwrap,
} from '@/shared/api/sdk'
import type { ArchitectureEstimateIn } from '@/shared/api/sdk'

/**
 * Start a baseline scan (202). One intent key per click; a same-key replay returns the same run.
 * The caller puts the run id in `?run=` so a reload keeps following it.
 */
export function useStartScan(architectureId: string, versionId: string | null | undefined) {
  const intent = useIntentKey()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        startRunV1ArchitecturesArchitectureVersionsVersionRunsPost({
          path: { architecture: architectureId, version: versionId ?? '' },
          headers: intent.headers(),
          throwOnError: true,
        }),
      ),
    onSuccess: (run) => {
      intent.reset()
      qc.setQueryData(keys.run(run.id), run)
    },
  })
}

function useFindingRefresh(findingId: string) {
  const qc = useQueryClient()
  return (finding: unknown) => {
    qc.setQueryData(keys.finding(findingId), finding)
    // A waiver changes `status`, so the filtered list no longer contains it.
    void qc.invalidateQueries({ queryKey: ['findings'] })
  }
}

/** Waive with a reason (required by the API) and an optional expiry. */
export function useWaiveFinding(findingId: string) {
  const refresh = useFindingRefresh(findingId)
  return useMutation({
    mutationFn: (body: { reason: string; expiresAt?: string | null }) =>
      unwrap(
        waiveFindingV1FindingsFindingWaivePost({
          path: { finding: findingId },
          body: { reason: body.reason, expiresAt: body.expiresAt ?? null },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

export function useRevokeWaiver(findingId: string) {
  const refresh = useFindingRefresh(findingId)
  return useMutation({
    mutationFn: () =>
      unwrap(
        revokeWaiverV1FindingsFindingWaiverDelete({
          path: { finding: findingId },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

/**
 * Fix → a warehouse proposal (201), never a graph write. The ops come from the catalog-shaped rule
 * table in `lib/fixes.ts`; the warehouse validates them and returns its stable codes if not.
 */
export function useFixFinding(architectureId: string) {
  const intent = useIntentKey()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: {
      findingId: string
      title: string
      ops: Array<Record<string, unknown>>
    }) =>
      unwrap(
        fixFindingV1FindingsFindingFixPost({
          path: { finding: args.findingId },
          body: { title: args.title, ops: args.ops },
          headers: intent.headers(),
          throwOnError: true,
        }),
      ),
    onSuccess: (reference, args) => {
      intent.reset()
      void qc.invalidateQueries({ queryKey: ['proposals', architectureId] })
      void qc.invalidateQueries({ queryKey: keys.finding(args.findingId) })
      qc.setQueryData(['proposal-ref', reference.proposalId], reference)
    },
  })
}

/** Admin-only: scan each new version once edits are quiet for `quietSeconds`. */
export function useSetScanPolicy(projectId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (autoScan: boolean) => {
      if (!projectId) throw new Error('The project is still loading.')
      return unwrap(
        putScanPolicyV1ProjectsProjectScanPolicyPut({
          path: { project: projectId },
          body: { autoScan },
          throwOnError: true,
        }),
      )
    },
    onSuccess: (policy) => {
      if (projectId) qc.setQueryData(keys.scanPolicy(projectId), policy)
    },
  })
}

/**
 * What-if pricing of the live graph under another workload profile (`POST …/cost-estimate`).
 * A computation, not work: no Idempotency-Key, nothing stored.
 */
export function useWhatIfEstimate(architectureId: string) {
  return useMutation({
    mutationFn: (body: ArchitectureEstimateIn) =>
      unwrap(
        estimateArchitectureV1ArchitecturesArchitectureCostEstimatePost({
          path: { architecture: architectureId },
          body,
          throwOnError: true,
        }),
      ),
  })
}

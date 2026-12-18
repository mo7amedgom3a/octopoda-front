import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useIntentKey } from '@/shared/api/idempotency'
import {
  approveTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeApprovePost,
  diffTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeDiffGet,
  editTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeEditPost,
  generateTerraformCodeV1ArchitecturesArchitectureTerraformCodeGeneratePost,
  getRunV1AgentRunsRunGet,
  getTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeGet,
  listTerraformCodeV1ArchitecturesArchitectureTerraformCodeGet,
  rejectTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeRejectPost,
  unwrap,
} from '@/shared/api/sdk'

const RUN_POLL_MS = 2_000
/** An edit is re-verified in the background: poll the revision until its verdict lands. */
const VERIFY_POLL_MS = 3_000

export const codeKeys = {
  all: (arcId: string) => ['terraform-code', arcId] as const,
  list: (arcId: string) => ['terraform-code', arcId, 'list'] as const,
  detail: (arcId: string, codeId: string) => ['terraform-code', arcId, 'detail', codeId] as const,
  diff: (arcId: string, codeId: string, against: string) =>
    ['terraform-code', arcId, 'diff', codeId, against] as const,
}

/** `{latest, approved, history}`: the draft to review, the code in force, and the trail. */
export function terraformCodesQuery(arcId: string) {
  return queryOptions({
    queryKey: codeKeys.list(arcId),
    queryFn: () =>
      unwrap(
        listTerraformCodeV1ArchitecturesArchitectureTerraformCodeGet({
          path: { architecture: arcId },
          throwOnError: true,
        }),
      ),
    staleTime: 15_000,
  })
}

/** One revision with its files. A fresh edit is polled until the sandbox verdict arrives. */
export function terraformCodeQuery(arcId: string, codeId: string) {
  return queryOptions({
    queryKey: codeKeys.detail(arcId, codeId),
    queryFn: () =>
      unwrap(
        getTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeGet({
          path: { architecture: arcId, code: codeId },
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
    refetchInterval: (query) => {
      const code = query.state.data
      return code &&
        code.status === 'draft' &&
        !code.validation.verified &&
        !code.validation.skipped
        ? VERIFY_POLL_MS
        : false
    },
  })
}

/** `against`: `parent`, `approved`, `static` or another revision's id. */
export function terraformCodeDiffQuery(arcId: string, codeId: string, against: string) {
  return queryOptions({
    queryKey: codeKeys.diff(arcId, codeId, against),
    queryFn: () =>
      unwrap(
        diffTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeDiffGet({
          path: { architecture: arcId, code: codeId },
          query: { against },
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
  })
}

function useRefreshAfterCodeChange(arcId: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: codeKeys.all(arcId) }),
      // Approved code is what the live view and every version preview now show.
      qc.invalidateQueries({ queryKey: ['terraform', arcId] }),
      qc.invalidateQueries({ queryKey: ['terraform-module', arcId] }),
    ])
}

/** Approve a verified draft on the current head (engineer+). 409 when the head moved. */
export function useApproveCode(arcId: string) {
  const refresh = useRefreshAfterCodeChange(arcId)
  return useMutation({
    mutationFn: (codeId: string) =>
      unwrap(
        approveTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeApprovePost({
          path: { architecture: arcId, code: codeId },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

export function useRejectCode(arcId: string) {
  const refresh = useRefreshAfterCodeChange(arcId)
  return useMutation({
    mutationFn: (codeId: string) =>
      unwrap(
        rejectTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeRejectPost({
          path: { architecture: arcId, code: codeId },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

/** A person's edit: a new draft, re-verified in the sandbox before it can be approved. */
export function useEditCode(arcId: string) {
  const refresh = useRefreshAfterCodeChange(arcId)
  return useMutation({
    mutationFn: (args: { codeId: string; files: Record<string, string> }) =>
      unwrap(
        editTerraformCodeV1ArchitecturesArchitectureTerraformCodeCodeEditPost({
          path: { architecture: arcId, code: args.codeId },
          body: { files: args.files },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

export type GenerateMode = 'full' | 'update'

/**
 * Start the Terraform author (A11): it writes every module, checks the contract and runs
 * fmt/init/validate/tflint/plan in the sandbox, repairing as it goes. Polled until it finishes;
 * its draft then appears as `latest`.
 */
export function useGenerateCode(arcId: string) {
  const intent = useIntentKey()
  const refresh = useRefreshAfterCodeChange(arcId)
  const [runId, setRunId] = useState<string | null>(null)

  const start = useMutation({
    mutationFn: async (args: { mode?: GenerateMode; request?: string }) => {
      const accepted = await unwrap(
        generateTerraformCodeV1ArchitecturesArchitectureTerraformCodeGeneratePost({
          path: { architecture: arcId },
          body: { mode: args.mode ?? null, request: args.request?.trim() || null },
          headers: intent.headers(),
          throwOnError: true,
        }),
      )
      return accepted.runId
    },
    onSuccess: (id) => {
      intent.reset()
      setRunId(id)
    },
  })

  const run = useQuery({
    queryKey: ['run-terraform-code', runId],
    queryFn: async () => {
      const body = await unwrap(
        getRunV1AgentRunsRunGet({ path: { run: runId ?? '' }, throwOnError: true }),
      )
      if (body.status !== 'running') await refresh()
      return body
    },
    enabled: runId !== null,
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== 'running' ? false : RUN_POLL_MS,
  })
  const running = runId !== null && (run.data === undefined || run.data.status === 'running')

  return {
    start: (args: { mode?: GenerateMode; request?: string } = {}) => start.mutate(args),
    starting: start.isPending,
    error: start.error ?? run.error,
    running,
    finished: running ? undefined : run.data,
  }
}

export type CodeAuthor = ReturnType<typeof useGenerateCode>

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useIntentKey } from '@/shared/api/idempotency'
import {
  approveTerraformPlanV1ArchitecturesArchitectureTerraformPlansPlanApprovePost,
  editTerraformPlanV1ArchitecturesArchitectureTerraformPlansPlanEditPost,
  getRunV1AgentRunsRunGet,
  listTerraformPlansV1ArchitecturesArchitectureTerraformPlansGet,
  sendMessageV1AgentSessionsSessionMessagesPost,
  startSessionV1ProjectsProjectAgentSessionsPost,
  unwrap,
} from '@/shared/api/sdk'
import type { TerraformGenerationSpec } from '@/shared/api/sdk'

const PLANNER = 'terraform'
const RUN_POLL_MS = 1_500

/** Prefix of every plan query of an architecture (approve/edit/a finished run invalidate it). */
export const planKeys = {
  all: (arcId: string) => ['terraform-plans', arcId] as const,
}

/** `{latest, approved, history}`: the draft to review, the plan in force, and the trail. */
export function terraformPlansQuery(arcId: string) {
  return queryOptions({
    queryKey: planKeys.all(arcId),
    queryFn: () =>
      unwrap(
        listTerraformPlansV1ArchitecturesArchitectureTerraformPlansGet({
          path: { architecture: arcId },
          throwOnError: true,
        }),
      ),
    staleTime: 15_000,
  })
}

function useRefreshAfterPlanChange(arcId: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: planKeys.all(arcId) }),
      // The approved spec shapes the live view and every version preview.
      qc.invalidateQueries({ queryKey: ['terraform', arcId] }),
      qc.invalidateQueries({ queryKey: ['terraform-module', arcId] }),
    ])
}

/** Approve a draft that checks clean against the head (engineer+). */
export function useApprovePlan(arcId: string) {
  const refresh = useRefreshAfterPlanChange(arcId)
  return useMutation({
    mutationFn: (planId: string) =>
      unwrap(
        approveTerraformPlanV1ArchitecturesArchitectureTerraformPlansPlanApprovePost({
          path: { architecture: arcId, plan: planId },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

/** A person's edit: a new draft that must check clean (`422 OCTO_TF_422_SPEC` lists the issues). */
export function useEditPlan(arcId: string) {
  const refresh = useRefreshAfterPlanChange(arcId)
  return useMutation({
    mutationFn: (args: { planId: string; spec: TerraformGenerationSpec }) =>
      unwrap(
        editTerraformPlanV1ArchitecturesArchitectureTerraformPlansPlanEditPost({
          path: { architecture: arcId, plan: args.planId },
          body: { spec: args.spec },
          throwOnError: true,
        }),
      ),
    onSuccess: refresh,
  })
}

/**
 * Start the A10 planner: a new agent session on this architecture with one `terraform` turn.
 * The run is polled until it finishes, then the plans refresh (its draft appears as `latest`).
 */
export function usePlanTerraform(arcId: string, projectId: string | undefined) {
  const intent = useIntentKey()
  const refresh = useRefreshAfterPlanChange(arcId)
  const [runId, setRunId] = useState<string | null>(null)

  const start = useMutation({
    mutationFn: async (feedback?: string) => {
      if (!projectId) throw new Error('The project is still loading. Try again in a moment.')
      const session = await unwrap(
        startSessionV1ProjectsProjectAgentSessionsPost({
          path: { project: projectId },
          body: { architectureId: arcId, title: 'Terraform plan', client: 'studio' },
          throwOnError: true,
        }),
      )
      const text = feedback?.trim()
        ? `Plan the Terraform. Reviewer feedback: ${feedback.trim()}`
        : 'Plan the Terraform'
      const accepted = await unwrap(
        sendMessageV1AgentSessionsSessionMessagesPost({
          path: { session: session.id },
          body: { text, agent: PLANNER },
          headers: intent.headers(),
          throwOnError: true,
        }),
      )
      return accepted.run.id
    },
    onSuccess: (id) => {
      intent.reset()
      setRunId(id)
    },
  })

  const run = useQuery({
    queryKey: ['run-terraform-plan', runId],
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
    start: (feedback?: string) => start.mutate(feedback),
    starting: start.isPending,
    error: start.error ?? run.error,
    running,
    /** The last planner run once it finished (`report.terraformPlan`, or its error). */
    finished: running ? undefined : run.data,
  }
}

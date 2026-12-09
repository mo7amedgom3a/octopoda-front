import { z } from 'zod'

/**
 * The nine `agent.*` frames the runner writes to the outbox (backend
 * `agents/application/runner.py`). Every frame carries the session, the run and a per-run `seq`,
 * so a consumer can filter by session and order by seq. Unknown frames are skipped, never thrown.
 */
const frame = z.object({
  sessionId: z.string(),
  runId: z.string(),
  seq: z.number().int().nonnegative(),
})

const costDelta = z.object({
  currentCents: z.number().nullish(),
  proposedCents: z.number().nullish(),
  deltaCents: z.number(),
})

/** The Terraform files a proposal changes against the head (`diff_terraform`), by line count. */
const terraformChanges = z.object({
  files: z.number(),
  added: z.number(),
  removed: z.number(),
  changes: z
    .array(
      z.object({
        path: z.string(),
        status: z.enum(['added', 'modified', 'removed']),
        added: z.number(),
        removed: z.number(),
      }),
    )
    .default([]),
})

const choiceOption = z.object({ id: z.string(), label: z.string(), hint: z.string().nullish() })
const choiceQuestion = z.object({
  id: z.string(),
  prompt: z.string(),
  options: z.array(choiceOption).min(1),
  multi: z.boolean().nullish(),
  recommended: z.string().nullish(),
  why: z.string().nullish(),
})

/**
 * A durable run stopped for a person: a clarifying question, a destructive approval, or
 * `choices` (the requirements before a design, or the design review): every question offers
 * options to pick, never a blank box.
 */
const interruptBody = z.object({
  kind: z.enum(['question', 'approval', 'choices']),
  prompt: z.string(),
  options: z.array(z.string()).nullish(),
  questions: z.array(choiceQuestion).nullish(),
  allowNote: z.boolean().nullish(),
  /** `review`: the go / redesign / cancel decision before the proposal. */
  stage: z.string().nullish(),
})

const interrupt = frame.extend({
  type: z.literal('agent.interrupt'),
  interrupt: interruptBody,
})

const node = frame.extend({
  type: z.literal('agent.node'),
  node: z.string(),
  agent: z.string(),
  detail: z.record(z.string(), z.unknown()).nullish(),
})

const token = frame.extend({ type: z.literal('agent.token'), text: z.string() })

const toolCall = frame.extend({
  type: z.literal('agent.tool_call'),
  toolCallId: z.string(),
  tool: z.string(),
  arguments: z.unknown(),
})

/** A sandbox check started: its shell (`workspaceId`) can be watched read-only until it ends. */
const toolProgress = frame.extend({
  type: z.literal('agent.tool_progress'),
  toolCallId: z.string(),
  workspaceId: z.string().nullish(),
  phase: z.string(),
})

const toolResult = frame.extend({
  type: z.literal('agent.tool_result'),
  toolCallId: z.string(),
  tool: z.string(),
  ok: z.boolean(),
  denied: z.boolean(),
  latencyMs: z.number().nullish(),
  summary: z.unknown(),
  /** A sandbox check's session (redacted, last 32 KB), for "Show output". */
  logTail: z.string().nullish(),
})

/** What a designed proposal was sized for: the person's choices, the tier and the budget fit. */
const requirementsBrief = z.object({
  labels: z.array(z.string()).default([]),
  tier: z.string().nullish(),
  assumed: z.boolean().nullish(),
  budgetFit: z
    .object({
      budget: z.string().nullish(),
      fits: z.boolean(),
      proposedCents: z.number().nullish(),
    })
    .nullish(),
})

const proposal = frame.extend({
  type: z.literal('agent.proposal'),
  proposalId: z.string(),
  title: z.string().nullish(),
  costDelta: costDelta.nullish(),
  terraform: terraformChanges.nullish(),
  requirements: requirementsBrief.nullish(),
})

const done = frame.extend({
  type: z.literal('agent.done'),
  status: z.enum(['running', 'succeeded', 'failed', 'cancelled', 'interrupted']),
  proposalId: z.string().nullish(),
})

const error = frame.extend({
  type: z.literal('agent.error'),
  error: z.object({ code: z.string().nullish(), message: z.string() }).nullish(),
})

export const agentEventSchema = z.discriminatedUnion('type', [
  node,
  token,
  toolCall,
  toolProgress,
  toolResult,
  proposal,
  interrupt,
  done,
  error,
])

export type AgentEvent = z.infer<typeof agentEventSchema>
export type AgentCostDelta = z.infer<typeof costDelta>
export type AgentTerraformChanges = z.infer<typeof terraformChanges>
/** Parse the run report's `terraform` block (the same shape as the event's). */
export function parseTerraformChanges(value: unknown): AgentTerraformChanges | null {
  const parsed = terraformChanges.safeParse(value)
  return parsed.success ? parsed.data : null
}
export type AgentRequirementsBrief = z.infer<typeof requirementsBrief>
/** The run report's `requirements` (+ `budgetFit`) as the proposal card shows them. */
export function parseRequirementsBrief(
  report: Record<string, unknown> | null | undefined,
): AgentRequirementsBrief | null {
  const known = report?.requirements as Record<string, unknown> | undefined
  if (!known || typeof known !== 'object') return null
  const sizing = known.sizing as Record<string, unknown> | undefined
  const parsed = requirementsBrief.safeParse({
    labels: known.labels,
    tier: sizing?.tier,
    assumed: known.assumed,
    budgetFit: report?.budgetFit,
  })
  return parsed.success && parsed.data.labels.length > 0 ? parsed.data : null
}
export type AgentInterrupt = z.infer<typeof interruptBody>
export type AgentChoiceQuestion = z.infer<typeof choiceQuestion>
/** A stored interrupt (a reloaded transcript's message); `null` when it is not a known shape. */
export function parseInterrupt(value: unknown): AgentInterrupt | null {
  const parsed = interruptBody.safeParse(value)
  return parsed.success ? parsed.data : null
}

/** Parse one realtime frame; `null` for anything that is not a complete `agent.*` event. */
export function parseAgentEvent(type: string, payload: Record<string, unknown>): AgentEvent | null {
  if (!type.startsWith('agent.')) return null
  const result = agentEventSchema.safeParse({ type, ...payload })
  return result.success ? result.data : null
}

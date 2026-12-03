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

/** A durable run stopped for a person: a clarifying question or a destructive approval. */
const interrupt = frame.extend({
  type: z.literal('agent.interrupt'),
  interrupt: z.object({
    kind: z.enum(['question', 'approval']),
    prompt: z.string(),
    options: z.array(z.string()).nullish(),
  }),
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

const proposal = frame.extend({
  type: z.literal('agent.proposal'),
  proposalId: z.string(),
  title: z.string().nullish(),
  costDelta: costDelta.nullish(),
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
export type AgentInterrupt = Extract<AgentEvent, { type: 'agent.interrupt' }>['interrupt']

/** Parse one realtime frame; `null` for anything that is not a complete `agent.*` event. */
export function parseAgentEvent(type: string, payload: Record<string, unknown>): AgentEvent | null {
  if (!type.startsWith('agent.')) return null
  const result = agentEventSchema.safeParse({ type, ...payload })
  return result.success ? result.data : null
}

/** View types for the agent chat (FE-07). API DTOs come from the generated client. */
import type {
  AgentCostDelta,
  AgentInterrupt,
  AgentRequirementsBrief,
  AgentTerraformChanges,
} from './schemas/events'

export type RunStatus = 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted'
export type ToolState = 'running' | 'ok' | 'error' | 'denied'

export interface StepPart {
  kind: 'step'
  seq: number
  node: string
  agent: string
  detail: Record<string, unknown>
}

export interface TextPart {
  kind: 'text'
  seq: number
  text: string
}

export interface ToolPart {
  kind: 'tool'
  seq: number
  /** `tcl_…`; absent on a hydrating placeholder only. */
  id?: string
  tool: string
  arguments: unknown
  state: ToolState
  latencyMs?: number | null
  /** The brief the stream carries (`_brief` on the backend). */
  summary?: unknown
  /** The stored result, when this part came from the transcript instead of the stream. */
  result?: unknown
  /** A sandbox check's shell (`ws_…`), known once it starts (`agent.tool_progress`). */
  workspaceId?: string
  /** A sandbox check's session log, once it has finished (stream frame or stored result). */
  logTail?: string
}

export interface ProposalPart {
  kind: 'proposal'
  seq: number
  proposalId: string
  title?: string | null
  costDelta?: AgentCostDelta | null
  terraform?: AgentTerraformChanges | null
  requirements?: AgentRequirementsBrief | null
}

export interface ErrorPart {
  kind: 'error'
  seq: number
  code?: string | null
  message: string
}

/** A run paused for a person (durable runs only). `resolved` records the answer this tab sent. */
export interface InterruptPart {
  kind: 'interrupt'
  seq: number
  interrupt: AgentInterrupt
  resolved?: InterruptResolution
}

/** What the person sent: a text answer, an approval, or the chosen option id(s) per question. */
export interface InterruptResolution {
  answer?: string
  approve?: boolean
  answers?: Record<string, string[]>
  note?: string
}

export type RunPart = StepPart | TextPart | ToolPart | ProposalPart | InterruptPart | ErrorPart

/** One run as it streams: parts in `seq` order plus the run's status. */
export interface LiveRun {
  id: string
  sessionId: string
  agent: string
  status: RunStatus
  parts: RunPart[]
  /** Highest `seq` applied, for token dedupe. */
  lastSeq: number
  startedAt: number
}

/** A message the person sent that the server transcript does not carry yet. */
export interface PendingTurn {
  id: string
  sessionId: string
  text: string
  agent: string
  runId?: string
  createdAt: number
}

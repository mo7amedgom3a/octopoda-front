import type { AgentEvent } from '../schemas/events'
import type {
  InterruptResolution,
  LiveRun,
  RunPart,
  RunStatus,
  ToolPart,
  ToolState,
} from '../types'

/**
 * Pure reducer for the `agent.*` stream. One run, parts in `seq` order, no React and no store:
 *
 * - discrete parts are inserted by `seq` and deduped by it, so a duplicate frame changes nothing;
 * - tokens append to the trailing text part, so a reply is one paragraph-sized block, not 60;
 * - a tool result merges into its tool call (by `toolCallId`), it never becomes a new part, and so
 *   does a sandbox check's progress (its `workspaceId`, so the chat can watch the shell);
 * - an interrupt stays on the run after `agent.done {status: interrupted}`; a resume resolves it
 *   and the same run continues with the same id and an increasing `seq`;
 * - ordering is the server's `seq`; a late token (`seq <= lastSeq`) is dropped as stale.
 */
export function newLiveRun(event: AgentEvent): LiveRun {
  return {
    id: event.runId,
    sessionId: event.sessionId,
    agent: event.type === 'agent.node' ? event.agent : '',
    status: 'running',
    parts: [],
    lastSeq: 0,
    startedAt: Date.now(),
  }
}

export function applyRunEvent(run: LiveRun, event: AgentEvent): LiveRun {
  if (event.type === 'agent.done') {
    return { ...run, status: event.status, lastSeq: Math.max(run.lastSeq, event.seq) }
  }
  const next = { ...run, lastSeq: Math.max(run.lastSeq, event.seq) }
  switch (event.type) {
    case 'agent.node':
      return {
        ...next,
        parts: insertPart(run.parts, {
          kind: 'step',
          seq: event.seq,
          node: event.node,
          agent: event.agent,
          detail: event.detail ?? {},
        }),
      }
    case 'agent.token':
      if (event.seq <= run.lastSeq) return run
      return { ...next, parts: appendText(run.parts, event.seq, event.text) }
    case 'agent.tool_call':
      if (hasTool(run.parts, event.toolCallId)) return next
      return {
        ...next,
        parts: insertPart(run.parts, {
          kind: 'tool',
          seq: event.seq,
          id: event.toolCallId,
          tool: event.tool,
          arguments: event.arguments,
          state: 'running',
        }),
      }
    case 'agent.tool_progress':
      return { ...next, parts: mergeToolProgress(run.parts, event) }
    case 'agent.tool_result':
      return { ...next, parts: mergeToolResult(run.parts, event) }
    case 'agent.proposal':
      return {
        ...next,
        parts: insertPart(run.parts, {
          kind: 'proposal',
          seq: event.seq,
          proposalId: event.proposalId,
          title: event.title,
          costDelta: event.costDelta,
          terraform: event.terraform,
          requirements: event.requirements,
        }),
      }
    case 'agent.interrupt':
      return {
        ...next,
        parts: insertPart(run.parts, {
          kind: 'interrupt',
          seq: event.seq,
          interrupt: event.interrupt,
        }),
      }
    case 'agent.error':
      return {
        ...next,
        parts: insertPart(run.parts, {
          kind: 'error',
          seq: event.seq,
          code: event.error?.code,
          message: event.error?.message ?? 'The run failed',
        }),
      }
    default:
      return next
  }
}

/** Mark the person's answer locally, so the card turns read-only before the server confirms it. */
export function resolveInterrupt(run: LiveRun, resolution: InterruptResolution): LiveRun {
  let index = -1
  for (let i = run.parts.length - 1; i >= 0; i -= 1) {
    const part = run.parts[i]
    if (part?.kind === 'interrupt' && !part.resolved) {
      index = i
      break
    }
  }
  if (index === -1) return run
  const parts = run.parts.map((part, i) =>
    i === index && part.kind === 'interrupt' ? { ...part, resolved: resolution } : part,
  )
  return { ...run, status: 'running', parts }
}

/** A run the transcript says is still going: keep only what the stream cannot replay (tool calls). */
export function hydratedRun(args: {
  runId: string
  sessionId: string
  agent: string
  status: RunStatus
  startedAt?: number
  toolCalls: readonly {
    id: string
    tool: string
    args?: unknown
    result?: unknown
    status: string
    latencyMs?: number | null
    createdAt: string
  }[]
}): LiveRun {
  const parts: RunPart[] = args.toolCalls.map((call, index) => ({
    kind: 'tool',
    // Negative: committed calls sort before anything this tab streams after a reload.
    seq: -1000 + index,
    id: call.id,
    tool: call.tool,
    arguments: call.args,
    result: call.result,
    state: toolState(call.status),
    latencyMs: call.latencyMs ?? null,
    // A check still running after a reload: its sandbox is named after the call.
    workspaceId:
      toolState(call.status) === 'running' && isSandboxTool(call.tool)
        ? checkWorkspace(call.id)
        : undefined,
  }))
  return {
    id: args.runId,
    sessionId: args.sessionId,
    agent: args.agent,
    status: args.status,
    parts,
    lastSeq: 0,
    startedAt: args.startedAt ?? Date.now(),
  }
}

export function toolState(status: string): ToolState {
  if (status === 'ok') return 'ok'
  if (status === 'denied') return 'denied'
  if (status === 'error') return 'error'
  return 'running'
}

/** Agent tools that run a sandbox (and stream it into the chat while they run). */
export const SANDBOX_TOOLS: ReadonlySet<string> = new Set(['sandbox_validate', 'sandbox_scan'])

export function isSandboxTool(tool: string): boolean {
  return SANDBOX_TOOLS.has(tool)
}

/** A check's sandbox id: the backend names it after the tool call (`tcl_X` → `ws_X`). */
export function checkWorkspace(toolCallId: string): string {
  return `ws_${toolCallId.slice(toolCallId.indexOf('_') + 1)}`
}

function hasTool(parts: readonly RunPart[], id: string): boolean {
  return parts.some((part) => part.kind === 'tool' && part.id === id)
}

function insertPart(parts: RunPart[], part: RunPart): RunPart[] {
  if (parts.some((existing) => existing.seq === part.seq)) return parts
  const index = parts.findIndex((existing) => existing.seq > part.seq)
  if (index === -1) return [...parts, part]
  return [...parts.slice(0, index), part, ...parts.slice(index)]
}

function appendText(parts: RunPart[], seq: number, text: string): RunPart[] {
  const last = parts.at(-1)
  if (last?.kind === 'text' && last.seq < seq) {
    return [...parts.slice(0, -1), { ...last, text: last.text + text }]
  }
  return insertPart(parts, { kind: 'text', seq, text })
}

function mergeToolProgress(
  parts: RunPart[],
  event: Extract<AgentEvent, { type: 'agent.tool_progress' }>,
): RunPart[] {
  if (!event.workspaceId) return parts
  return parts.map((part) =>
    part.kind === 'tool' && part.id === event.toolCallId && part.state === 'running'
      ? { ...part, workspaceId: event.workspaceId ?? undefined }
      : part,
  )
}

function mergeToolResult(
  parts: RunPart[],
  event: Extract<AgentEvent, { type: 'agent.tool_result' }>,
): RunPart[] {
  const state: ToolState = event.denied ? 'denied' : event.ok ? 'ok' : 'error'
  const index = parts.findIndex((part) => part.kind === 'tool' && part.id === event.toolCallId)
  if (index === -1) {
    const part: ToolPart = {
      kind: 'tool',
      seq: event.seq,
      id: event.toolCallId,
      tool: event.tool,
      arguments: undefined,
      state,
      latencyMs: event.latencyMs ?? null,
      summary: event.summary,
      logTail: event.logTail ?? undefined,
    }
    return insertPart(parts, part)
  }
  return parts.map((part, i) =>
    i === index && part.kind === 'tool'
      ? {
          ...part,
          state,
          latencyMs: event.latencyMs ?? null,
          summary: event.summary,
          logTail: event.logTail ?? undefined,
        }
      : part,
  )
}

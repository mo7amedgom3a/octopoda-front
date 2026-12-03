import { ChevronRight } from 'lucide-react'

import { RelativeTime } from '@/components/data'
import { MarkdownText } from '@/shared/ui/markdown'
import type {
  AgentMessageOut,
  AgentRunOut,
  AgentToolCallOut,
} from '@/shared/api/generated/types.gen'

import { agentName } from '../lib/labels'
import { isSandboxTool, toolState } from '../lib/stream'
import type { AgentInterrupt } from '../schemas/events'
import type { LiveRun as LiveRunModel, PendingTurn, ToolPart } from '../types'
import { AgentProposalCard } from './ProposalCard'
import { InterruptCard } from './InterruptCard'
import { LiveRun } from './LiveRun'
import { ToolStep } from './ToolStep'

/** Committed transcript + optimistic turns + any run still streaming, in send order. */
export function Transcript({
  arcId,
  messages,
  runs,
  pending,
  live,
  names,
}: {
  arcId: string
  messages: AgentMessageOut[]
  runs: AgentRunOut[]
  pending: PendingTurn[]
  live: LiveRunModel[]
  names?: Record<string, string>
}) {
  // While the transcript refetch settles, the live run and the committed message can both be here.
  // The live run wins (it has the streamed text); the committed copy takes over when it is dropped.
  const liveIds = new Set(live.map((run) => run.id))
  const committed = messages.filter(
    (message) => !(message.role === 'assistant' && message.runId && liveIds.has(message.runId)),
  )
  // Same for a sent turn: the server transcript already has the user message, the optimistic copy
  // is only there until it does. Consume one committed message per pending text, from the end.
  const seenUserTexts = committed.filter((m) => m.role === 'user').map((m) => m.text)
  const pendingTurns = pending.filter((turn) => {
    const index = seenUserTexts.lastIndexOf(turn.text)
    if (index === -1) return true
    seenUserTexts.splice(index, 1)
    return false
  })
  return (
    <div className="space-y-5">
      {committed.map((message) =>
        message.role === 'user' ? (
          <UserTurn key={message.id} text={message.text} at={message.createdAt} />
        ) : message.role === 'assistant' ? (
          <AssistantTurn
            key={message.id}
            message={message}
            run={runs.find((item) => item.id === message.runId)}
            arcId={arcId}
            names={names}
          />
        ) : null,
      )}
      {pendingTurns.map((turn) => (
        <UserTurn key={turn.id} text={turn.text} at={turn.createdAt} sending={!turn.runId} />
      ))}
      {live.map((run) => (
        <LiveRun key={run.id} run={run} arcId={arcId} names={names} />
      ))}
    </div>
  )
}

function UserTurn({ text, at, sending }: { text: string; at: string | number; sending?: boolean }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="bg-sunken max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap">
        {text}
      </div>
      <p className="text-2xs text-ink-4">
        {sending ? 'Sending…' : <RelativeTime value={new Date(at)} />}
      </p>
    </div>
  )
}

function AssistantTurn({
  message,
  run,
  arcId,
  names,
}: {
  message: AgentMessageOut
  run?: AgentRunOut
  arcId: string
  names?: Record<string, string>
}) {
  const sources = (message.sources ?? []).filter(
    (source) => typeof source.title === 'string' || typeof source.url === 'string',
  )
  const toolCalls = run?.toolCalls ?? []
  // A reload has no live run: the transcript's run row says it is still waiting, and the message
  // carries the pending interrupt. Once the run moves on, the card is stale and disappears.
  const interrupt = run?.status === 'interrupted' ? interruptOf(message) : null
  return (
    <div className="space-y-2">
      <p className="text-2xs text-ink-4 flex items-center gap-1.5">
        <span>{agentName(message.agent ?? 'agent', names)}</span>
        <span aria-hidden>·</span>
        <RelativeTime value={message.createdAt} />
      </p>
      <MarkdownText text={message.text} className="text-sm" />
      {interrupt && message.runId && message.runId === run?.id && (
        <InterruptCard runId={message.runId} sessionId={run.sessionId} interrupt={interrupt} />
      )}
      {message.proposalId && (
        <AgentProposalCard arcId={arcId} proposalId={message.proposalId} report={run?.report} />
      )}
      {sources.length > 0 && <Sources sources={sources} />}
      {toolCalls.length > 0 && <RecordedTools calls={toolCalls} arcId={arcId} />}
      <RunFooter run={run} />
    </div>
  )
}

/** The pending interrupt as the generated client returns it (`{kind, prompt, options}`). */
function interruptOf(message: AgentMessageOut): AgentInterrupt | null {
  const value = message.interrupt
  if (!value || typeof value.prompt !== 'string') return null
  if (value.kind !== 'question' && value.kind !== 'approval') return null
  return {
    kind: value.kind,
    prompt: value.prompt,
    options: Array.isArray(value.options)
      ? value.options.filter((item): item is string => typeof item === 'string')
      : [],
  }
}

/** What a finished run used: hidden when the gateway reported no usage (the mock does not). */
function RunFooter({ run }: { run?: AgentRunOut }) {
  if (!run) return null
  const tokens = (run.inputTokens ?? 0) + (run.outputTokens ?? 0)
  const micros = run.costMicros ?? 0
  if (tokens === 0 && micros === 0) return null
  return (
    <p
      className="text-2xs text-ink-4"
      title={run.workflowId ? `Workflow ${run.workflowId}` : undefined}
    >
      {tokens > 0 && <span>{tokens.toLocaleString()} tokens</span>}
      {tokens > 0 && micros > 0 && <span aria-hidden> · </span>}
      {micros > 0 && <span>${(micros / 1_000_000).toFixed(4)}</span>}
    </p>
  )
}

function Sources({ sources }: { sources: Record<string, unknown>[] }) {
  return (
    <div className="text-2xs text-ink-3 space-y-1">
      <p className="text-ink-4 font-medium tracking-wide uppercase">Sources</p>
      <ul className="space-y-0.5">
        {sources.map((source, index) => {
          const title = typeof source.title === 'string' ? source.title : null
          const url = typeof source.url === 'string' ? source.url : null
          return (
            <li key={`${url ?? title ?? 'source'}-${index}`}>
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="hover:text-ink underline underline-offset-2"
                >
                  {title ?? url}
                </a>
              ) : (
                title
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * Tool calls are the only step record the backend keeps; show them without inventing chips.
 * Sandbox checks stay visible below the group: their saved output ("Show output") is the evidence
 * a reviewer looks for, so it should not hide behind "N tool calls".
 */
function RecordedTools({ calls, arcId }: { calls: AgentToolCallOut[]; arcId: string }) {
  const checks = calls.filter((call) => isSandboxTool(call.tool))
  const step = (call: AgentToolCallOut) => (
    <ToolStep
      key={call.id}
      part={toToolPart(call)}
      runId={call.runId ?? undefined}
      arcId={arcId}
      dense
    />
  )
  return (
    <div className="space-y-1">
      <details className="group">
        <summary className="text-2xs text-ink-3 hover:text-ink-2 inline-flex h-5 cursor-pointer list-none items-center gap-1 rounded-sm px-1 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3 transition-transform group-open:rotate-90" />
          {calls.length} tool call{calls.length === 1 ? '' : 's'}
        </summary>
        <div className="mt-1 space-y-1 pl-4">
          {calls.filter((call) => !isSandboxTool(call.tool)).map(step)}
        </div>
      </details>
      {checks.length > 0 && (
        <div className="space-y-1" data-testid="recorded-checks">
          {checks.map(step)}
        </div>
      )}
    </div>
  )
}

function toToolPart(call: AgentToolCallOut): ToolPart {
  return {
    kind: 'tool',
    seq: 0,
    id: call.id,
    tool: call.tool,
    arguments: call.args,
    state: toolState(call.status),
    latencyMs: call.latencyMs,
    result: call.result,
  }
}

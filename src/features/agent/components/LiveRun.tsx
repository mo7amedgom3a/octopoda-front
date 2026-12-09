import { Loader2 } from 'lucide-react'

import { cn } from '@/shared/lib/utils'

import { agentName, runStatusLabel } from '../lib/labels'
import type { LiveRun as LiveRunModel, RunPart } from '../types'
import { InterruptCard } from './InterruptCard'
import { AgentProposalCard } from './ProposalCard'
import { AgentStep } from './AgentStep'
import { ToolStep } from './ToolStep'

/** A run in progress (or one that ended without a transcript yet): parts in the server's `seq` order. */
export function LiveRun({
  run,
  arcId,
  names,
}: {
  run: LiveRunModel
  arcId: string
  names?: Record<string, string>
}) {
  const running = run.status === 'running'
  return (
    <div className="space-y-1.5" aria-busy={running} data-testid="agent-run">
      <p className="text-2xs text-ink-4 flex items-center gap-1.5">
        {running && <Loader2 className="size-3 animate-spin" aria-hidden />}
        <span>{agentName(run.agent, names)}</span>
        <span aria-hidden>·</span>
        <span>{running ? 'Working' : runStatusLabel(run.status)}</span>
      </p>
      {run.parts.length === 0 && running && <p className="text-ink-3 text-sm">Starting…</p>}
      {run.parts.map((part) => (
        <RunPartView
          key={`${part.kind}-${part.seq}`}
          part={part}
          arcId={arcId}
          names={names}
          live={running}
          sessionId={run.sessionId}
          runId={run.id}
        />
      ))}
    </div>
  )
}

function RunPartView({
  part,
  arcId,
  names,
  live,
  sessionId,
  runId,
}: {
  part: RunPart
  arcId: string
  names?: Record<string, string>
  live: boolean
  sessionId: string
  runId: string
}) {
  switch (part.kind) {
    case 'step':
      return <AgentStep part={part} names={names} />
    case 'tool':
      return <ToolStep part={part} runId={runId} arcId={arcId} />
    case 'text':
      return (
        <p
          aria-live={live ? 'polite' : undefined}
          className={cn('text-ink text-sm leading-6 whitespace-pre-wrap')}
        >
          {part.text}
        </p>
      )
    case 'proposal':
      return (
        <AgentProposalCard
          arcId={arcId}
          proposalId={part.proposalId}
          title={part.title}
          costDelta={part.costDelta}
          terraform={part.terraform}
          requirements={part.requirements}
        />
      )
    case 'interrupt':
      return (
        <InterruptCard
          runId={runId}
          sessionId={sessionId}
          interrupt={part.interrupt}
          resolved={part.resolved}
        />
      )
    case 'error':
      return (
        <p role="alert" className="text-diff-removed-fg text-sm">
          {part.message}
          {part.code && <span className="text-ink-4 ml-2 font-mono text-xs">{part.code}</span>}
        </p>
      )
  }
}

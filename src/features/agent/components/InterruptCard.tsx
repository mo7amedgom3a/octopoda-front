import { useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, X } from 'lucide-react'
import { useId, useState } from 'react'

import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import { Button } from '@/shared/ui/button'
import { Textarea } from '@/shared/ui/textarea'

import { useResumeAgentRun } from '../api/mutations'
import type { AgentInterrupt } from '../schemas/events'

/**
 * The two things a durable run can wait for: a clarifying question (free text) and an approval for
 * a destructive change (Approve / Decline). `POST /agent/runs/{run}/resume` continues the **same**
 * run and stream. `resolved` is set locally the moment the server accepts the answer, so the card
 * turns into a record instead of inviting a second click.
 */
export function InterruptCard({
  runId,
  sessionId,
  interrupt,
  resolved,
}: {
  runId: string
  sessionId: string
  interrupt: AgentInterrupt
  resolved?: { answer?: string; approve?: boolean }
}) {
  const qc = useQueryClient()
  const resume = useResumeAgentRun()
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputId = useId()
  const question = interrupt.kind === 'question'

  function fail(cause: unknown) {
    if (isApiError(cause) && cause.code === 'OCTO_AGENT_409_NOT_INTERRUPTED') {
      setError('This run was already answered somewhere else. The chat is refreshing.')
      void qc.invalidateQueries({ queryKey: keys.agentSession(sessionId) })
      return
    }
    setError(isApiError(cause) ? cause.message : 'Could not answer the agent. Try again.')
  }

  function submit(payload: { answer?: string; approve?: boolean }) {
    setError(null)
    resume.mutate({ runId, ...payload }, { onError: fail })
  }

  if (resolved) {
    return (
      <div
        data-testid="agent-interrupt"
        data-state="resolved"
        className="bg-surface mt-2 rounded-lg border p-3"
      >
        <p className="text-2xs text-ink-4 flex items-center gap-1.5 font-medium tracking-wide uppercase">
          <Check className="size-3" aria-hidden />
          {question ? 'Answered' : resolved.approve ? 'Approved' : 'Declined'}
        </p>
        <p className="text-ink-2 mt-1.5 text-sm whitespace-pre-wrap">
          {question ? resolved.answer : interrupt.prompt}
        </p>
      </div>
    )
  }

  return (
    <div
      data-testid="agent-interrupt"
      data-state="open"
      className="border-border bg-surface mt-2 rounded-lg border p-3"
    >
      <p className="text-2xs text-ink-4 flex items-center gap-1.5 font-medium tracking-wide uppercase">
        {question ? 'The agent needs an answer' : 'Approval needed'}
      </p>
      <p className="text-ink mt-1.5 text-sm whitespace-pre-wrap">{interrupt.prompt}</p>

      {question ? (
        <div className="mt-2.5 space-y-2">
          <label htmlFor={inputId} className="sr-only">
            Your answer
          </label>
          <Textarea
            id={inputId}
            aria-label="Your answer"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Answer the agent…"
            rows={2}
            maxLength={8_000}
            className="text-sm"
            disabled={resume.isPending}
          />
          <Button
            size="sm"
            onClick={() => submit({ answer: answer.trim() })}
            disabled={!answer.trim() || resume.isPending}
          >
            {resume.isPending ? <Loader2 className="size-3 animate-spin" /> : null}
            Send answer
          </Button>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => submit({ approve: true })} disabled={resume.isPending}>
            {resume.isPending ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <Check className="size-3" />
            )}
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => submit({ approve: false })}
            disabled={resume.isPending}
          >
            <X className="size-3" />
            Decline
          </Button>
          <span className="text-2xs text-ink-4">
            Approving only prepares the proposal; you still review it.
          </span>
        </div>
      )}

      {error && (
        <p role="alert" className="text-diff-removed-fg mt-2 text-xs">
          {error}
        </p>
      )}
    </div>
  )
}

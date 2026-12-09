import { useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Sparkles, X } from 'lucide-react'
import { useId, useState } from 'react'

import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Textarea } from '@/shared/ui/textarea'

import { useResumeAgentRun } from '../api/mutations'
import type { AgentChoiceQuestion, AgentInterrupt } from '../schemas/events'
import { answerLines, recommendedAnswers } from '../lib/choices'
import type { InterruptResolution } from '../types'

/**
 * What a durable run can wait for:
 * - `choices`: the requirements before a design (users, activity, budget…) or the design review
 *   (create / cheaper / more resilient / cancel). The person picks options, never types an essay.
 * - `question`: a clarifying question (its `options`, if any, are one-click answers).
 * - `approval`: a destructive change (Approve / Decline).
 *
 * `POST /agent/runs/{run}/resume` continues the **same** run and stream. `resolved` is set locally
 * the moment the server accepts the answer, so the card turns into a record instead of inviting a
 * second click.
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
  resolved?: InterruptResolution
}) {
  const qc = useQueryClient()
  const resume = useResumeAgentRun()
  const [error, setError] = useState<string | null>(null)

  function fail(cause: unknown) {
    if (isApiError(cause) && cause.code === 'OCTO_AGENT_409_NOT_INTERRUPTED') {
      setError('This run was already answered somewhere else. The chat is refreshing.')
      void qc.invalidateQueries({ queryKey: keys.agentSession(sessionId) })
      return
    }
    setError(isApiError(cause) ? cause.message : 'Could not answer the agent. Try again.')
  }

  function submit(payload: InterruptResolution) {
    setError(null)
    resume.mutate({ runId, ...payload }, { onError: fail })
  }

  if (resolved) return <Resolved interrupt={interrupt} resolved={resolved} />

  const questions = interrupt.kind === 'choices' ? (interrupt.questions ?? []) : []
  const review = interrupt.stage === 'review' && questions.length === 1
  return (
    <div
      data-testid="agent-interrupt"
      data-state="open"
      data-kind={interrupt.kind}
      data-stage={interrupt.stage ?? undefined}
      className="border-border bg-surface mt-2 rounded-lg border p-3"
    >
      <p className="text-2xs text-ink-4 flex items-center gap-1.5 font-medium tracking-wide uppercase">
        {heading(interrupt, review)}
      </p>
      <p className="text-ink mt-1.5 text-sm whitespace-pre-wrap">{interrupt.prompt}</p>

      {interrupt.kind === 'choices' && review && questions[0] ? (
        <ReviewActions
          question={questions[0]}
          pending={resume.isPending}
          onPick={(id) => submit({ answers: { [questions[0]!.id]: [id] } })}
        />
      ) : interrupt.kind === 'choices' ? (
        <ChoicesForm
          questions={questions}
          allowNote={Boolean(interrupt.allowNote)}
          pending={resume.isPending}
          onSubmit={(answers, note) => submit({ answers, ...(note ? { note } : {}) })}
        />
      ) : interrupt.kind === 'question' ? (
        <QuestionForm
          options={interrupt.options ?? []}
          pending={resume.isPending}
          onSubmit={(answer) => submit({ answer })}
        />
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

function heading(interrupt: AgentInterrupt, review: boolean): string {
  if (interrupt.kind === 'approval') return 'Approval needed'
  if (interrupt.kind === 'question') return 'The agent needs an answer'
  if (interrupt.stage === 'placement') return 'Choose where it goes'
  return review ? 'Review the design' : 'Pick your requirements'
}

/** The record left once the person answered. */
function Resolved({
  interrupt,
  resolved,
}: {
  interrupt: AgentInterrupt
  resolved: InterruptResolution
}) {
  const lines =
    interrupt.kind === 'choices'
      ? answerLines(interrupt.questions ?? [], resolved.answers ?? {})
      : [interrupt.kind === 'question' ? (resolved.answer ?? '') : interrupt.prompt]
  const label =
    interrupt.kind === 'approval' ? (resolved.approve ? 'Approved' : 'Declined') : 'Answered'
  return (
    <div
      data-testid="agent-interrupt"
      data-state="resolved"
      data-kind={interrupt.kind}
      className="bg-surface mt-2 rounded-lg border p-3"
    >
      <p className="text-2xs text-ink-4 flex items-center gap-1.5 font-medium tracking-wide uppercase">
        <Check className="size-3" aria-hidden />
        {label}
      </p>
      <ul className="text-ink-2 mt-1.5 space-y-0.5 text-sm">
        {lines.map((line) => (
          <li key={line} className="whitespace-pre-wrap">
            {line}
          </li>
        ))}
        {resolved.note && <li className="text-ink-3">Note: {resolved.note}</li>}
      </ul>
    </div>
  )
}

function ChoicesForm({
  questions,
  allowNote,
  pending,
  onSubmit,
}: {
  questions: AgentChoiceQuestion[]
  allowNote: boolean
  pending: boolean
  onSubmit: (answers: Record<string, string[]>, note: string) => void
}) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [note, setNote] = useState('')
  const noteId = useId()
  const complete = questions.every((question) => (answers[question.id] ?? []).length > 0)
  const answered = questions.filter((question) => (answers[question.id] ?? []).length > 0).length

  function toggle(question: AgentChoiceQuestion, id: string) {
    setAnswers((current) => {
      const chosen = current[question.id] ?? []
      const next = question.multi
        ? chosen.includes(id)
          ? chosen.filter((item) => item !== id)
          : [...chosen, id]
        : [id]
      return { ...current, [question.id]: next }
    })
  }

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (complete) onSubmit(answers, note.trim())
      }}
    >
      {questions.map((question) => (
        <fieldset key={question.id} data-question={question.id} className="space-y-1.5">
          <legend className="text-ink text-sm font-medium">{question.prompt}</legend>
          {question.why && <p className="text-2xs text-ink-4">{question.why}</p>}
          <div
            role={question.multi ? 'group' : 'radiogroup'}
            aria-label={question.prompt}
            className="flex flex-wrap gap-1.5"
          >
            {question.options.map((option) => {
              const selected = (answers[question.id] ?? []).includes(option.id)
              return (
                <button
                  key={option.id}
                  type="button"
                  role={question.multi ? 'checkbox' : 'radio'}
                  aria-checked={selected}
                  data-option={option.id}
                  disabled={pending}
                  onClick={() => toggle(question, option.id)}
                  title={option.hint ?? undefined}
                  className={cn(
                    'rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors',
                    selected
                      ? 'border-ring bg-ring/10 text-ink ring-ring/40 ring-1'
                      : 'border-border text-ink-2 hover:border-ink-4',
                  )}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    {selected && <Check className="size-3" aria-hidden />}
                    {option.label}
                    {question.recommended === option.id && (
                      <span className="text-2xs text-ink-4 font-normal">· suggested</span>
                    )}
                  </span>
                  {option.hint && (
                    <span className="text-2xs text-ink-4 block font-normal">{option.hint}</span>
                  )}
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}

      {allowNote && (
        <div className="space-y-1">
          <label htmlFor={noteId} className="text-2xs text-ink-4">
            Anything else the design should know? (optional)
          </label>
          <Textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={1}
            maxLength={1_000}
            className="text-sm"
            disabled={pending}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={!complete || pending}>
          {pending ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
          Send answers
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => setAnswers(recommendedAnswers(questions))}
        >
          <Sparkles className="size-3" />
          Use suggested
        </Button>
        <span className="text-2xs text-ink-4" aria-live="polite">
          {answered} of {questions.length} answered
        </span>
      </div>
    </form>
  )
}

/** The design review: one click creates the proposal, redesigns it, or cancels. */
function ReviewActions({
  question,
  pending,
  onPick,
}: {
  question: AgentChoiceQuestion
  pending: boolean
  onPick: (id: string) => void
}) {
  return (
    <div
      className="mt-2.5 flex flex-wrap items-center gap-2"
      role="group"
      aria-label={question.prompt}
    >
      {question.options.map((option) => (
        <Button
          key={option.id}
          size="sm"
          data-option={option.id}
          variant={option.id === (question.recommended ?? 'create') ? 'default' : 'outline'}
          disabled={pending}
          onClick={() => onPick(option.id)}
          title={option.hint ?? undefined}
        >
          {pending && option.id === question.recommended ? (
            <Loader2 className="size-3 animate-spin" />
          ) : null}
          {option.label}
        </Button>
      ))}
    </div>
  )
}

/** A free-text question; when the agent offered options, they answer in one click. */
function QuestionForm({
  options,
  pending,
  onSubmit,
}: {
  options: string[]
  pending: boolean
  onSubmit: (answer: string) => void
}) {
  const [answer, setAnswer] = useState('')
  const inputId = useId()
  return (
    <div className="mt-2.5 space-y-2">
      {options.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {options.map((option) => (
            <Button
              key={option}
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => onSubmit(option)}
            >
              {option}
            </Button>
          ))}
        </div>
      )}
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
        disabled={pending}
      />
      <Button
        size="sm"
        onClick={() => onSubmit(answer.trim())}
        disabled={!answer.trim() || pending}
      >
        {pending ? <Loader2 className="size-3 animate-spin" /> : null}
        Send answer
      </Button>
    </div>
  )
}

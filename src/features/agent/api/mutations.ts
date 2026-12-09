import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import {
  cancelRunV1AgentRunsRunCancelPost,
  resumeRunV1AgentRunsRunResumePost,
  sendMessageV1AgentSessionsSessionMessagesPost,
  startSessionV1ProjectsProjectAgentSessionsPost,
  unwrap,
} from '@/shared/api/sdk'

import { useAgentStore } from '../store'
import type { InterruptResolution } from '../types'

/** One chat per architecture, created lazily on the first message (engineer+). */
export function useStartAgentSession(projectId: string | undefined, arcId: string) {
  return useMutation({
    mutationFn: async (title?: string) => {
      if (!projectId) throw new Error('The project is still loading. Try again in a moment.')
      return unwrap(
        startSessionV1ProjectsProjectAgentSessionsPost({
          path: { project: projectId },
          body: {
            architectureId: arcId,
            title: title?.slice(0, 200) || undefined,
            client: 'studio',
          },
          throwOnError: true,
        }),
      )
    },
  })
}

/**
 * Send a turn (202). The `Idempotency-Key` is one per message and survives a retry; `resetIntent`
 * is called when the person edits the draft or picks another agent, so the next send is a new intent.
 * The session id is an argument, not a hook closure: the first message creates the chat and sends in
 * the same click.
 */
export function useSendAgentMessage() {
  const intent = useIntentKey()
  const mutation = useMutation({
    mutationFn: async (args: {
      sessionId: string
      text: string
      agent: string
      context?: Record<string, unknown>
    }) => {
      return unwrap(
        sendMessageV1AgentSessionsSessionMessagesPost({
          path: { session: args.sessionId },
          body: { text: args.text, agent: args.agent, context: args.context },
          headers: intent.headers(),
          throwOnError: true,
        }),
      )
    },
    onSuccess: () => intent.reset(),
  })
  return { ...mutation, resetIntent: intent.reset }
}

/** Stops the run at its next checkpoint; `agent.done` closes it with `status: "cancelled"`. */
export function useCancelAgentRun() {
  return useMutation({
    mutationFn: (runId: string) =>
      unwrap(cancelRunV1AgentRunsRunCancelPost({ path: { run: runId }, throwOnError: true })),
  })
}

/**
 * Answers an interrupted run: a question (``answer``) or a destructive approval (``approve``).
 * The endpoint takes no Idempotency-Key — it is a guarded state transition (`409 NOT_INTERRUPTED`
 * when someone else already answered). The local run is marked working again on success, and the
 * stream continues with the same run id and seq.
 */
export function useResumeAgentRun() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { runId: string } & InterruptResolution) =>
      unwrap(
        resumeRunV1AgentRunsRunResumePost({
          path: { run: args.runId },
          body: {
            answer: args.answer,
            approve: args.approve,
            answers: args.answers,
            note: args.note,
          },
          throwOnError: true,
        }),
      ),
    onSuccess: (run, args) => {
      const store = useAgentStore.getState()
      store.resolveInterrupt(args.runId, {
        answer: args.answer,
        approve: args.approve,
        answers: args.answers,
        note: args.note,
      })
      store.markRunning(args.runId)
      void qc.invalidateQueries({ queryKey: keys.agentSession(run.sessionId) })
    },
  })
}

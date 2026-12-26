import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Bot, Maximize2, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ErrorState } from '@/components/feedback'
import { MAIN_PAGE } from '@/canvas/pages'
import { useCanvasUi } from '@/canvas/ui-store'
import { architectureQuery } from '@/features/architecture-canvas'
import { useOpenProposalId } from '@/features/proposals'
import { isApiError } from '@/shared/api/errors'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { useGraphStore } from '@/stores/graph'
import { setAgentChatBusy, setAgentChatVisible } from '@/services/own-proposals'

import { agentSessionQuery, agentsQuery } from '../api/queries'
import { takeAgentAsks, takeMentions } from '@/shared/lib/agent-commands'
import {
  type Mention,
  mentionContext,
  mentionsIn,
  type PickedMention,
  sameMention,
  tokenFor,
} from '@/shared/lib/mentions'

import { useCancelAgentRun, useSendAgentMessage, useStartAgentSession } from '../api/mutations'
import { agentNames } from '../lib/labels'
import { forgetLastSession, rememberLastSession } from '../lib/session-storage'
import { hydratedRun } from '../lib/stream'
import { selectActiveRun, useAgentStore } from '../store'
import type { LiveRun, PendingTurn } from '../types'
import { useAgentSession } from '../hooks/useAgentSession'
import { useCanvasSelection } from '../hooks/useCanvasSelection'
import { AgentPicker } from './AgentPicker'
import { ChatEmpty } from './ChatEmpty'
import { Composer } from './Composer'
import { SessionList } from './SessionList'
import { Transcript } from './Transcript'

type Variant = 'panel' | 'page'

export interface AgentChatProps {
  arcId: string
  variant?: Variant
  /** `?session=` on the `/agent` route. */
  sessionId?: string
  /** Keep the URL truthful: called with a session id, or `undefined` for "New chat". */
  onSession?: (sessionId: string | undefined) => void
}

/**
 * The agent chat (FE-07): one chat per architecture, one run at a time. Server state (transcript,
 * runs, catalog) lives in TanStack Query; the live run lives in the feature store and is replaced by
 * the committed transcript when `agent.done` triggers a refetch.
 */
export function AgentChat({ arcId, variant = 'panel', sessionId, onSession }: AgentChatProps) {
  const arc = useQuery(architectureQuery(arcId))
  const catalog = useQuery(agentsQuery())
  const active = useAgentSession(arcId, sessionId)
  const detail = useQuery({ ...agentSessionQuery(active ?? 'none'), enabled: Boolean(active) })
  const canTalk = usePermission('agent')
  const archived = Boolean(arc.data?.archivedAt)
  const canUse = canTalk && !archived
  const proposalId = useOpenProposalId()
  const names = useMemo(() => agentNames(catalog.data?.agents), [catalog.data])

  // Next to the canvas, a message is about the open page and what is selected on it.
  const openPage = useCanvasUi((s) => s.lastPage[arcId]) ?? MAIN_PAGE
  const page = variant === 'panel' ? openPage : null
  const { selected, leaveOut } = useCanvasSelection(arcId, page)

  const [draft, setDraft] = useState('')
  const [picked, setPicked] = useState<PickedMention[]>([])
  const [agent, setAgent] = useState('chat')
  const [sendError, setSendError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // The Reviewer needs an open proposal, the classifier needs something generic to classify.
  const graphComponents = useGraphStore((s) => s.committed?.components)
  const hasGeneric = useMemo(
    () => Object.values(graphComponents ?? {}).some((component) => component.kind === 'generic'),
    [graphComponents],
  )
  const pickedAgent =
    (agent === 'reviewer' && !proposalId) || (agent === 'classifier' && !hasGeneric)
      ? 'chat'
      : agent

  const runs = useAgentStore((s) => s.runs)
  const pendingBySession = useAgentStore((s) => s.pending)
  const live = useMemo(
    () =>
      active
        ? Object.values(runs)
            .filter((run) => run.sessionId === active)
            .sort((a, b) => a.startedAt - b.startedAt)
        : [],
    [runs, active],
  )
  const pending = useMemo<PendingTurn[]>(
    () => (active ? (pendingBySession[active] ?? []) : []),
    [pendingBySession, active],
  )
  const liveRun = active ? selectActiveRun(runs, active) : undefined
  const transcriptRun = detail.data?.runs.find(
    (run) => run.status === 'running' || run.status === 'interrupted',
  )
  const runningId = liveRun?.id ?? transcriptRun?.id
  const running = Boolean(runningId)
  // A durable run stopped for a question/approval: the composer is blocked until it is answered.
  const waiting = detail.data?.session.status === 'waiting' || liveRun?.status === 'interrupted'

  const start = useStartAgentSession(arc.data?.projectId, arcId)
  const send = useSendAgentMessage()
  const cancel = useCancelAgentRun()
  const scrollRef = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const [away, setAway] = useState(false)
  const surface = useId()

  // The proposal toast is redundant while this chat is on screen with a run going.
  useEffect(() => {
    setAgentChatVisible(surface, true)
    return () => {
      setAgentChatVisible(surface, false)
      setAgentChatBusy(surface, false)
    }
  }, [surface])

  // Derived from the store + transcript, so a missed `agent.done` cannot leave the mute stuck on.
  useEffect(() => {
    setAgentChatBusy(surface, running)
  }, [surface, running])

  // A stored chat is adopted on mount; put it in the URL so reloads and shared links agree.
  useEffect(() => {
    if (active && sessionId !== active) onSession?.(active)
  }, [active, sessionId, onSession])

  // The transcript is the record: register the chat and revive a run a reload interrupted.
  useEffect(() => {
    if (!active || !detail.data) return
    if (detail.data.session.architectureId !== arcId) {
      useAgentStore.getState().drop(active)
      forgetLastSession(arcId)
      toast.error('This chat belongs to another architecture.')
      return
    }
    useAgentStore.getState().register(active, arcId)
    for (const run of detail.data.runs) {
      if (run.status !== 'running') continue
      useAgentStore.getState().hydrateRunning(
        hydratedRun({
          runId: run.id,
          sessionId: active,
          agent: run.agent,
          status: 'running',
          startedAt: new Date(run.startedAt).getTime(),
          toolCalls: run.toolCalls ?? [],
        }),
      )
    }
    // A live run the transcript no longer has (or has finished) is stale: a missed `agent.done`
    // must not leave the composer stuck on Stop.
    for (const run of Object.values(useAgentStore.getState().runs)) {
      if (run.sessionId !== active) continue
      const recorded = detail.data.runs.find((item) => item.id === run.id)
      if (!recorded || recorded.status !== 'running') {
        useAgentStore.getState().finishRun(run.id)
      }
    }
  }, [active, detail.data, arcId])

  // A 404 means gone (or not ours): forget it and offer a new chat.
  useEffect(() => {
    if (!active || !detail.isError) return
    if (isApiError(detail.error) && detail.error.isNotFound) {
      useAgentStore.getState().drop(active)
      forgetLastSession(arcId)
      onSession?.(undefined)
    }
  }, [active, detail.isError, detail.error, arcId, onSession])

  const scrollToEnd = useCallback(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
    stick.current = true
    setAway(false)
  }, [])

  const bottomSignal = useMemo(() => {
    const lastText = (run: LiveRun) => {
      const part = run.parts.at(-1)
      return part?.kind === 'text' ? part.text.length : 0
    }
    return [
      detail.data?.messages.length ?? 0,
      detail.data?.runs.length ?? 0,
      pending.length,
      live.map((run) => `${run.parts.length}:${lastText(run)}`).join('|'),
    ].join('/')
  }, [detail.data, pending, live])

  useEffect(() => {
    if (stick.current) scrollToEnd()
  }, [bottomSignal, scrollToEnd])

  const onScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64
    setAway(!stick.current)
  }, [])

  function messageFor(error: unknown): string {
    if (isApiError(error)) {
      if (error.code === 'OCTO_AGENT_409_RUN_ACTIVE') {
        return 'This chat is already answering. Stop it or wait for it to finish.'
      }
      if (error.code === 'OCTO_AGENT_403_FORBIDDEN') {
        return 'Talking to the agent needs the engineer role.'
      }
      if (error.code === 'OCTO_AGENT_409_WAITING') {
        return 'Answer the agent’s question above before sending another message.'
      }
      return error.message
    }
    return error instanceof Error ? error.message : 'Could not reach the agent.'
  }

  async function onSend() {
    const text = draft.trim()
    if (!text || !canUse || running || waiting || starting || send.isPending) return
    const chosen = pickedAgent
    const mentions = [...mentionsIn(text, picked), ...selected]
    const context = {
      ...(chosen === 'reviewer' && proposalId ? { proposalId } : {}),
      ...(page ? { page } : {}),
      ...(mentions.length > 0 ? { mentions: mentionContext(mentions) } : {}),
    }
    setDraft('')
    const sent = await sendTurn(text, chosen, context)
    if (sent) setPicked([])
    else setDraft(text)
  }

  /** Remember what `@token` stands for; the token is unique among the mentions of this message. */
  function onMention(mention: Mention): string {
    const token = tokenFor(mention, picked)
    if (!picked.some((other) => sameMention(other, mention))) {
      setPicked([...picked, { ...mention, token }])
    }
    return token
  }

  /** Send one turn (creating the chat on the first one). Returns false when it failed. */
  async function sendTurn(
    text: string,
    chosen: string,
    context?: Record<string, unknown>,
  ): Promise<boolean> {
    setSendError(null)
    let localId: string | null = null
    try {
      setStarting(true)
      let session = active
      if (!session) {
        const created = await start.mutateAsync(text.slice(0, 120))
        session = created.id
        useAgentStore.getState().setActive(arcId, session)
        useAgentStore.getState().register(session, arcId)
        rememberLastSession(arcId, session)
      }
      localId = useAgentStore.getState().beginSend({ sessionId: session, text, agent: chosen })
      const out = await send.mutateAsync({ sessionId: session, text, agent: chosen, context })
      useAgentStore.getState().ackSend({
        sessionId: session,
        runId: out.run.id,
        agent: chosen,
        localId,
      })
      inputRef.current?.focus()
      return true
    } catch (error) {
      if (localId) useAgentStore.getState().failSend(localId)
      setSendError(messageFor(error))
      if (isApiError(error) && error.code === 'OCTO_AGENT_409_RUN_ACTIVE') void detail.refetch()
      return false
    } finally {
      setStarting(false)
    }
  }

  // "Organize with AI" (and other canvas asks) arrive here once the chat is on screen.
  const sendTurnRef = useRef(sendTurn)
  sendTurnRef.current = sendTurn
  const busy = !canUse || running || waiting || starting || send.isPending
  useEffect(() => {
    if (busy) return
    return takeAgentAsks(arcId, (ask) => {
      setAgent(ask.agent)
      void sendTurnRef.current(ask.text, ask.agent, ask.context)
    })
  }, [arcId, busy])

  // "Mention in chat" on the canvas.
  const onMentionRef = useRef(onMention)
  onMentionRef.current = onMention
  useEffect(() => {
    if (!canUse) return
    return takeMentions(arcId, (mention) => {
      const token = onMentionRef.current(mention)
      setDraft((text) => `${text}${text && !/\s$/.test(text) ? ' ' : ''}@${token} `)
      requestAnimationFrame(() => {
        const input = inputRef.current
        input?.focus()
        input?.setSelectionRange(input.value.length, input.value.length)
      })
    })
  }, [arcId, canUse])

  function onDraftChange(value: string) {
    setDraft(value)
    if (sendError) setSendError(null)
    send.resetIntent()
  }

  function onAgentChange(kind: string) {
    setAgent(kind)
    setSendError(null)
    send.resetIntent()
  }

  async function onStop() {
    if (!runningId) return
    try {
      await cancel.mutateAsync(runningId)
    } catch (error) {
      setSendError(messageFor(error))
    }
  }

  function onNewChat() {
    if (running) return
    useAgentStore.getState().newChat(arcId)
    forgetLastSession(arcId)
    setDraft('')
    setPicked([])
    setSendError(null)
    send.resetIntent()
    onSession?.(undefined)
  }

  /** Another chat of this architecture. One that is still answering keeps going in the background. */
  function onOpenChat(session: string) {
    if (session === active) return
    useAgentStore.getState().setActive(arcId, session)
    rememberLastSession(arcId, session)
    setDraft('')
    setPicked([])
    setSendError(null)
    send.resetIntent()
    onSession?.(session)
  }

  function onSuggestion(text: string) {
    setDraft(text)
    send.resetIntent()
    inputRef.current?.focus()
  }

  const messages = detail.data?.messages ?? []
  const detailError = detail.error
  const showEmpty =
    !active || (!detailError && messages.length === 0 && pending.length === 0 && live.length === 0)

  return (
    <div
      data-testid="agent-chat"
      className={cn('flex h-full min-h-0 flex-col', variant === 'page' ? 'text-base' : 'text-sm')}
    >
      <header className="bg-surface flex h-10 shrink-0 items-center gap-2 border-b px-3">
        {variant === 'page' && (
          <>
            <Bot className="text-ink-3 size-4" aria-hidden />
            <h1 className="text-sm font-medium">Agent</h1>
          </>
        )}
        <AgentPicker
          agents={catalog.data?.agents ?? []}
          value={pickedAgent}
          onChange={onAgentChange}
          disabled={Boolean(running) || starting}
          reviewerAvailable={Boolean(proposalId)}
          hasGeneric={hasGeneric}
        />
        {catalog.data && (
          <span
            className="text-2xs text-ink-3 bg-muted hidden h-5 items-center rounded-full px-2 font-medium sm:inline-flex"
            title={`${catalog.data.runtime} · ${catalog.data.model}. The runtime swaps behind the same API; the studio does not change.`}
          >
            {catalog.data.runtime === 'mock' ? 'Mock runtime' : catalog.data.runtime}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <SessionList arcId={arcId} active={active} onOpen={onOpenChat} />
          {variant === 'panel' && (
            <Button variant="ghost" size="icon-xs" asChild>
              <Link
                to="/architectures/$architectureId/agent"
                params={{ architectureId: arcId }}
                search={active ? { session: active } : {}}
                aria-label="Open the full agent view"
                title="Open the full agent view"
              >
                <Maximize2 className="size-3.5" />
              </Link>
            </Button>
          )}
          {canUse && (
            <Button
              variant="ghost"
              size={variant === 'page' ? 'xs' : 'icon-xs'}
              onClick={onNewChat}
              disabled={running || !active}
              aria-label="New chat"
              title={running ? 'Stop the run before starting a new chat' : 'New chat'}
            >
              <Plus className="size-3.5" />
              {variant === 'page' && 'New chat'}
            </Button>
          )}
        </div>
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        role="log"
        aria-label="Agent conversation"
        className="relative min-h-0 flex-1 overflow-y-auto"
      >
        <div
          className={cn(
            'px-3 py-3',
            variant === 'page' && 'mx-auto w-full max-w-[760px] px-6 py-6',
            showEmpty && 'flex min-h-full items-center justify-center',
          )}
        >
          {active && detailError ? (
            <ErrorState error={detailError} onRetry={() => void detail.refetch()} />
          ) : active && detail.isPending ? (
            <TranscriptSkeleton />
          ) : showEmpty ? (
            <ChatEmpty canUse={canUse} onSuggestion={onSuggestion} />
          ) : (
            <Transcript
              arcId={arcId}
              messages={messages}
              runs={detail.data?.runs ?? []}
              pending={pending}
              live={live}
              names={names}
              onCanvas={variant === 'panel'}
            />
          )}
        </div>
        {away && (
          <div className="pointer-events-none sticky bottom-2 flex justify-center">
            <Button
              variant="outline"
              size="xs"
              className="shadow-2 pointer-events-auto"
              onClick={scrollToEnd}
            >
              Jump to latest
            </Button>
          </div>
        )}
      </div>

      {canUse ? (
        <div className={cn('shrink-0 border-t', variant === 'page' && 'bg-canvas')}>
          <div className={cn(variant === 'page' && 'mx-auto w-full max-w-[760px]')}>
            <Composer
              arcId={arcId}
              page={page}
              onMention={onMention}
              selected={selected}
              onLeaveOut={leaveOut}
              value={draft}
              onChange={onDraftChange}
              onSend={() => void onSend()}
              onStop={() => void onStop()}
              running={running}
              waiting={waiting}
              stopping={cancel.isPending}
              disabled={starting || send.isPending || archived || arc.isPending}
              error={sendError}
              onRetry={() => void onSend()}
              hint={variant === 'page'}
              inputRef={inputRef}
            />
          </div>
        </div>
      ) : (
        <p className="text-ink-3 bg-surface shrink-0 border-t px-3 py-2 text-xs">
          {archived
            ? 'This architecture is archived. Unarchive it to ask the agent for changes.'
            : 'You can read this chat. Talking to the agent needs the engineer role.'}
        </p>
      )}
    </div>
  )
}

function TranscriptSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading the chat">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-14 w-3/4" />
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}

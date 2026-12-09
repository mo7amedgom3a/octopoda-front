import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'

import { applyRunEvent, newLiveRun, resolveInterrupt as withResolution } from '../lib/stream'
import type { AgentEvent } from '../schemas/events'
import type { InterruptResolution, LiveRun, PendingTurn } from '../types'

interface AgentState {
  /** The chat each architecture is looking at (also the URL/localStorage value). */
  activeByArch: Record<string, string | undefined>
  /** Sessions this tab knows about; events for anything else are ignored. */
  known: Record<string, string | undefined>
  /** Architectures whose "New chat"/dropped session must not be re-adopted from the URL or storage. */
  forgotten: Record<string, string | undefined>
  runs: Record<string, LiveRun>
  pending: Record<string, PendingTurn[]>

  setActive: (arcId: string, sessionId: string | undefined) => void
  register: (sessionId: string, arcId: string) => void
  applyEvent: (event: AgentEvent) => void
  /** A transcript run still marked running after a reload: keep its tool calls and carry on. */
  hydrateRunning: (run: LiveRun) => void
  beginSend: (args: { sessionId: string; text: string; agent: string }) => string
  ackSend: (args: { sessionId: string; runId: string; agent: string; localId: string }) => void
  failSend: (localId: string) => void
  finishRun: (runId: string) => void
  /** The server accepted a resume: show the run as working again. */
  markRunning: (runId: string) => void
  /** Record the answer locally, so the interrupt card is read-only while the run continues. */
  resolveInterrupt: (runId: string, resolution: InterruptResolution) => void
  /** Start over: the old chat is no longer on screen. */
  newChat: (arcId: string) => void
  drop: (sessionId: string | undefined) => void
  reset: () => void
}

const emptyState = () => ({
  activeByArch: {},
  known: {},
  forgotten: {},
  runs: {},
  pending: {},
})

export const useAgentStore = create<AgentState>()(
  immer((set) => ({
    ...emptyState(),

    setActive: (arcId, sessionId) =>
      set((s) => {
        if (sessionId) {
          s.activeByArch[arcId] = sessionId
          s.known[sessionId] = arcId
          delete s.forgotten[arcId]
        } else {
          delete s.activeByArch[arcId]
        }
      }),

    register: (sessionId, arcId) =>
      set((s) => {
        s.known[sessionId] = arcId
      }),

    applyEvent: (event) =>
      set((s) => {
        if (!s.known[event.sessionId]) return
        const existing = s.runs[event.runId]
        const run = existing ?? newLiveRun(event)
        s.runs[event.runId] = applyRunEvent(run, event)
      }),

    hydrateRunning: (run) =>
      set((s) => {
        if (s.runs[run.id]) return
        s.runs[run.id] = run
      }),

    beginSend: ({ sessionId, text, agent }) => {
      const id = `local-${crypto.randomUUID()}`
      set((s) => {
        const list = (s.pending[sessionId] ??= [])
        list.push({ id, sessionId, text, agent, createdAt: Date.now() })
      })
      return id
    },

    ackSend: ({ sessionId, runId, agent, localId }) =>
      set((s) => {
        const turn = s.pending[sessionId]?.find((item) => item.id === localId)
        if (turn) turn.runId = runId
        // Events can beat the 202 (the mock run is fast). Only fill a blank run.
        const existing = s.runs[runId]
        if (!existing) {
          s.runs[runId] = {
            id: runId,
            sessionId,
            agent,
            status: 'running',
            parts: [],
            lastSeq: 0,
            startedAt: Date.now(),
          }
        } else if (!existing.agent) {
          existing.agent = agent
        }
      }),

    failSend: (localId) =>
      set((s) => {
        for (const [sessionId, turns] of Object.entries(s.pending)) {
          const next = turns.filter((turn) => turn.id !== localId)
          if (next.length === 0) delete s.pending[sessionId]
          else s.pending[sessionId] = next
        }
      }),

    finishRun: (runId) =>
      set((s) => {
        delete s.runs[runId]
        for (const [sessionId, turns] of Object.entries(s.pending)) {
          const next = turns.filter((turn) => turn.runId !== runId)
          if (next.length === 0) delete s.pending[sessionId]
          else s.pending[sessionId] = next
        }
      }),

    markRunning: (runId) =>
      set((s) => {
        const run = s.runs[runId]
        if (run) run.status = 'running'
      }),

    resolveInterrupt: (runId, resolution) =>
      set((s) => {
        const run = s.runs[runId]
        if (run) s.runs[runId] = withResolution(run, resolution)
      }),

    newChat: (arcId) =>
      set((s) => {
        const sessionId = s.activeByArch[arcId]
        delete s.activeByArch[arcId]
        if (sessionId) s.forgotten[arcId] = sessionId
        if (!sessionId) return
        delete s.pending[sessionId]
        delete s.known[sessionId]
        for (const [runId, run] of Object.entries(s.runs)) {
          if (run.sessionId === sessionId) delete s.runs[runId]
        }
      }),

    drop: (sessionId) =>
      set((s) => {
        if (!sessionId) return
        delete s.known[sessionId]
        delete s.pending[sessionId]
        for (const [arcId, id] of Object.entries(s.activeByArch)) {
          if (id === sessionId) {
            delete s.activeByArch[arcId]
            s.forgotten[arcId] = sessionId
          }
        }
        for (const [runId, run] of Object.entries(s.runs)) {
          if (run.sessionId === sessionId) delete s.runs[runId]
        }
      }),

    reset: () => set(emptyState()),
  })),
)

/** The run blocking the composer: the newest working or paused (interrupted) run of one chat. */
export function selectActiveRun(runs: Record<string, LiveRun>, sessionId: string) {
  return Object.values(runs)
    .filter(
      (run) =>
        run.sessionId === sessionId && (run.status === 'running' || run.status === 'interrupted'),
    )
    .sort((a, b) => b.startedAt - a.startedAt)[0]
}

import type { StateCreator } from 'zustand'

import type { GraphOut } from '@/shared/api/sdk'

import { applyOps, GraphOpError, type GraphData, type PublicOp } from './ops'
import type { GraphStore } from './index'
import { pruneConfirmed } from './pending-ops.slice'

export type PatchResult = 'applied' | 'ignored' | 'buffered' | 'gap'

export interface GraphSlice {
  arcId: string | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: unknown
  /** The server-confirmed graph at `committed.revision`. */
  committed: GraphData | null
  /** Patches that arrived while loading; replayed on top of the loaded graph. */
  buffered: { revision: number; ops: PublicOp[] }[]
  open: (arcId: string) => void
  startLoading: () => void
  setLoaded: (graph: GraphOut) => void
  setLoadError: (error: unknown) => void
  /**
   * Apply a `graph.patched`. Only `head + 1` applies; older revisions are ignored (we already have
   * them); a jump or an op that doesn't fit is a `gap`, and the caller refetches.
   */
  applyPatch: (revision: number, ops: PublicOp[]) => PatchResult
}

export function toGraphData(graph: GraphOut): GraphData {
  return {
    revision: graph.revision,
    components: Object.fromEntries(graph.components.map((c) => [c.id, c])),
    connections: Object.fromEntries(graph.connections.map((e) => [e.id, e])),
  }
}

export const createGraphSlice: StateCreator<
  GraphStore,
  [['zustand/immer', never]],
  [],
  GraphSlice
> = (set, get) => ({
  arcId: null,
  status: 'idle',
  error: null,
  committed: null,
  buffered: [],

  open: (arcId) => {
    if (get().arcId === arcId) return
    set((s) => {
      s.arcId = arcId
      s.status = 'idle'
      s.error = null
      s.committed = null
      s.buffered = []
      s.pending = []
      s.conflict = null
      s.undoStack = []
      s.redoStack = []
      s.selection = { ids: [], hoverId: null, focusId: null }
    })
  },

  startLoading: () =>
    set((s) => {
      if (s.status !== 'ready') s.status = 'loading'
    }),

  setLoaded: (graph) =>
    set((s) => {
      if (graph.architectureId !== s.arcId) return
      // A refetch can race a patch that is newer than what the GET saw: keep the newer one.
      if (s.committed && s.committed.revision > graph.revision) return
      const data = toGraphData(graph)
      for (const p of s.buffered.sort((a, b) => a.revision - b.revision)) {
        if (p.revision !== data.revision + 1) continue
        try {
          applyOps(data, p.ops, p.revision)
        } catch {
          break
        }
      }
      s.committed = data
      s.buffered = []
      s.status = 'ready'
      s.error = null
      pruneConfirmed(s, data.revision)
    }),

  setLoadError: (error) =>
    set((s) => {
      s.status = s.committed ? 'ready' : 'error'
      s.error = error
    }),

  applyPatch: (revision, ops) => {
    const { committed, status } = get()
    if (!committed) {
      if (status === 'loading') {
        set((s) => {
          s.buffered.push({ revision, ops })
        })
        return 'buffered'
      }
      return 'ignored'
    }
    if (revision <= committed.revision) return 'ignored'
    if (revision !== committed.revision + 1) return 'gap'
    let result: PatchResult = 'applied'
    set((s) => {
      try {
        applyOps(s.committed!, ops, revision)
      } catch (error) {
        if (!(error instanceof GraphOpError)) throw error
        result = 'gap'
        return
      }
      // Our own optimistic entries are done once the graph reaches the revision they produced.
      pruneConfirmed(s, revision)
    })
    return result
  },
})

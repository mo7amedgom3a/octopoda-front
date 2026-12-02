/**
 * Graph replica for the open architecture (FE-02): the committed graph from the server, the
 * optimistic entries drawn on top of it, selection, conflict and undo. Writes go through
 * `services/changeset.service.ts`; realtime patches arrive through `useGraphSync`.
 */
import { produce } from 'immer'
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'

import { createGraphSlice, type GraphSlice } from './graph.slice'
import { applyPredicted, type GraphData } from './ops'
import { createPendingSlice, type PendingEntry, type PendingSlice } from './pending-ops.slice'
import { createSelectionSlice, type SelectionSlice } from './selection.slice'

export type GraphStore = GraphSlice & PendingSlice & SelectionSlice

export const useGraphStore = create<GraphStore>()(
  immer((...a) => ({
    ...createGraphSlice(...a),
    ...createPendingSlice(...a),
    ...createSelectionSlice(...a),
  })),
)

let memo: {
  committed: GraphData | null
  pending: PendingEntry[]
  result: GraphData | null
} | null = null

/** Committed graph + optimistic entries. Memoized on identity, so it's cheap to call in selectors. */
export function selectDisplayGraph(s: Pick<GraphStore, 'committed' | 'pending'>): GraphData | null {
  if (memo && memo.committed === s.committed && memo.pending === s.pending) return memo.result
  const result =
    s.committed && s.pending.length > 0
      ? produce(s.committed, (draft) => {
          for (const entry of s.pending) applyPredicted(draft, entry.predicted)
        })
      : s.committed
  memo = { committed: s.committed, pending: s.pending, result }
  return result
}

export function useDisplayGraph() {
  return useGraphStore(selectDisplayGraph)
}

export { toGraphData, type PatchResult } from './graph.slice'
export * from './ops'
export type { ConflictState, PendingEntry, UndoEntry } from './pending-ops.slice'
export type { SelectionState } from './selection.slice'

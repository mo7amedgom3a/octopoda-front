import type { StateCreator } from 'zustand'

import type { GraphStore } from './index'

export interface SelectionState {
  ids: string[]
  hoverId: string | null
  /** The component the inspector shows. */
  focusId: string | null
}

export interface SelectionSlice {
  selection: SelectionState
  select: (ids: string[], opts?: { additive?: boolean }) => void
  hover: (id: string | null) => void
  focus: (id: string | null) => void
}

export const createSelectionSlice: StateCreator<
  GraphStore,
  [['zustand/immer', never]],
  [],
  SelectionSlice
> = (set) => ({
  selection: { ids: [], hoverId: null, focusId: null },

  select: (ids, opts) =>
    set((s) => {
      const next = opts?.additive ? [...new Set([...s.selection.ids, ...ids])] : ids
      const focus = next.length === 1 ? next[0]! : next.length === 0 ? null : s.selection.focusId
      // No-op selects don't notify (the canvas and the store mirror each other).
      if (
        next.length === s.selection.ids.length &&
        next.every((id, i) => id === s.selection.ids[i]) &&
        focus === s.selection.focusId
      )
        return
      s.selection.ids = next
      s.selection.focusId = focus
    }),

  hover: (id) =>
    set((s) => {
      s.selection.hoverId = id
    }),

  focus: (id) =>
    set((s) => {
      s.selection.focusId = id
    }),
})

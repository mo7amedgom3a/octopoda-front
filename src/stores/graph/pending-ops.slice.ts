import type { StateCreator } from 'zustand'

import type { PublicOp, UiAction } from './ops'
import type { GraphStore } from './index'

export interface PendingEntry {
  id: string
  actions: UiAction[]
  /** What we expect the server to commit; drawn on top of the committed graph. */
  predicted: PublicOp[]
  /** Set once the server applied the batch: the entry disappears when the graph reaches it. */
  awaitRevision: number | null
  /** Action ref → server id, from the server's answer. */
  idMap: Record<string, string>
}

/**
 * Drop entries the committed graph has reached (`revision`) and point the selection at the real
 * ids they produced. Call inside a `set` (works on the immer draft).
 */
export function pruneConfirmed(s: GraphStore, revision: number) {
  const done = s.pending.filter((p) => p.awaitRevision != null && p.awaitRevision <= revision)
  if (done.length === 0) return
  s.pending = s.pending.filter((p) => !done.includes(p))
  const idMap = Object.assign({}, ...done.map((d) => d.idMap)) as Record<string, string>
  const map = (id: string) => idMap[id] ?? id
  s.selection.ids = s.selection.ids.map(map)
  if (s.selection.focusId) s.selection.focusId = map(s.selection.focusId)
  if (s.selection.hoverId) s.selection.hoverId = map(s.selection.hoverId)
}

/**
 * - `server`: the backend stored the change set as conflicted; resolve via `/change-sets/{id}/resolve`.
 * - `stale`: someone committed first and changed a field this edit touches; nothing of ours was
 *   stored, so "Keep mine" re-applies the edit on the new head and "Take theirs" drops it.
 */
export type ConflictState =
  | { kind: 'server'; changeSetId: string; message: string; paths: string[] }
  | {
      kind: 'stale'
      actions: UiAction[]
      label: string
      /** The canvas page the edit was made on. */
      viewId?: string
      message: string
      paths: string[]
    }

export interface UndoEntry {
  label: string
  inverse: UiAction[]
  /** The edit itself, to do it again after an undo; `idMap` names what it created. */
  actions?: UiAction[]
  idMap?: Record<string, string>
  viewId?: string
  /** When it was done (or undone), to order it with the drawing's own history. */
  at: number
}

export interface PendingSlice {
  pending: PendingEntry[]
  conflict: ConflictState | null
  undoStack: UndoEntry[]
  redoStack: UndoEntry[]
  addPending: (entry: PendingEntry) => void
  /** The server applied it at `revision`; keep drawing it until the committed graph catches up. */
  confirmPending: (id: string, revision: number, idMap: Record<string, string>) => void
  /** Roll back: stop drawing the entry. */
  dropPending: (id: string) => void
  setConflict: (conflict: ConflictState | null) => void
  /** A new edit forgets what was undone; doing one again (`redone`) keeps the rest. */
  pushUndo: (entry: Omit<UndoEntry, 'at'>, redone?: boolean) => void
  popUndo: () => UndoEntry | undefined
  pushRedo: (entry: UndoEntry) => void
  popRedo: () => UndoEntry | undefined
  /** An added component gets a new id when it is added again: later steps follow it. */
  renameInRedo: (from: string, to: string) => void
}

const UNDO_LIMIT = 50

export const createPendingSlice: StateCreator<
  GraphStore,
  [['zustand/immer', never]],
  [],
  PendingSlice
> = (set, get) => ({
  pending: [],
  conflict: null,
  undoStack: [],
  redoStack: [],

  addPending: (entry) =>
    set((s) => {
      s.pending.push(entry)
    }),

  confirmPending: (id, revision, idMap) =>
    set((s) => {
      const entry = s.pending.find((p) => p.id === id)
      if (!entry) return
      entry.awaitRevision = revision
      entry.idMap = idMap
      if (s.committed) pruneConfirmed(s, s.committed.revision)
    }),

  dropPending: (id) =>
    set((s) => {
      s.pending = s.pending.filter((p) => p.id !== id)
    }),

  setConflict: (conflict) =>
    set((s) => {
      s.conflict = conflict
    }),

  pushUndo: (entry, redone = false) =>
    set((s) => {
      s.undoStack.push({ ...entry, at: Date.now() })
      if (s.undoStack.length > UNDO_LIMIT) s.undoStack.shift()
      if (!redone) s.redoStack = []
    }),

  popUndo: () => {
    const top = get().undoStack.at(-1)
    if (top) {
      set((s) => {
        s.undoStack.pop()
      })
    }
    return top
  },

  pushRedo: (entry) =>
    set((s) => {
      s.redoStack.push({ ...entry, at: Date.now() })
    }),

  popRedo: () => {
    const top = get().redoStack.at(-1)
    if (top) {
      set((s) => {
        s.redoStack.pop()
      })
    }
    return top
  },

  renameInRedo: (from, to) =>
    set((s) => {
      s.redoStack = JSON.parse(
        JSON.stringify(s.redoStack).replaceAll(JSON.stringify(from), JSON.stringify(to)),
      ) as UndoEntry[]
    }),
})

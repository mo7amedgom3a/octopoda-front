import { create } from 'zustand'

import type { DropState } from './model'

/** How long an acknowledged override may disagree with the view before the view wins. */
export const OVERRIDE_TTL_MS = 10_000

interface Override {
  x: number
  y: number
  /** When the server acknowledged it; the override goes once a newer view arrives. */
  ackAt: number | null
}

interface CanvasUi {
  paletteOpen: boolean
  /** The kind being dragged from the palette (dataTransfer isn't readable during dragover). */
  draggingKind: string | null
  drop: { id: string; state: DropState; reason?: string } | null
  hoverEdge: string | null
  /** Where the person just put a node (absolute flow coords), until the view catches up. */
  overrides: Map<string, Override>
  /** The page last open per architecture (a closed proposal returns to it). */
  lastPage: Record<string, string>
  setLastPage: (arcId: string, page: string) => void
  /** Another page is about to be drawn: spots and hovers belong to the one that was. */
  leavePage: () => void
  setPaletteOpen: (open: boolean) => void
  setDraggingKind: (kind: string | null) => void
  setDrop: (drop: CanvasUi['drop']) => void
  setHoverEdge: (id: string | null) => void
  override: (id: string, at: { x: number; y: number }) => void
  ack: (id: string, renameTo?: string) => void
  forget: (id: string) => void
  /**
   * Drop acknowledged overrides the view now agrees with. A view fetched before the server applied
   * the move still has the old spot, so time alone would snap the node back; an override the view
   * never matches goes after `OVERRIDE_TTL_MS`.
   */
  prune: (drawn: ReadonlyMap<string, { x: number; y: number }>, viewFetchedAt: number) => void
}

export const useCanvasUi = create<CanvasUi>((set) => ({
  paletteOpen: true,
  draggingKind: null,
  drop: null,
  hoverEdge: null,
  overrides: new Map(),
  lastPage: {},
  setLastPage: (arcId, page) =>
    set((s) => (s.lastPage[arcId] === page ? s : { lastPage: { ...s.lastPage, [arcId]: page } })),
  leavePage: () => set({ overrides: new Map(), drop: null, hoverEdge: null }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setDraggingKind: (draggingKind) => set({ draggingKind }),
  setDrop: (drop) =>
    set((s) =>
      s.drop?.id === drop?.id && s.drop?.state === drop?.state && s.drop?.reason === drop?.reason
        ? s
        : { drop },
    ),
  setHoverEdge: (hoverEdge) => set({ hoverEdge }),
  override: (id, at) =>
    set((s) => {
      const overrides = new Map(s.overrides)
      overrides.set(id, { ...at, ackAt: null })
      return { overrides }
    }),
  ack: (id, renameTo) =>
    set((s) => {
      const o = s.overrides.get(id)
      if (!o) return s
      const overrides = new Map(s.overrides)
      overrides.delete(id)
      overrides.set(renameTo ?? id, { ...o, ackAt: Date.now() })
      return { overrides }
    }),
  forget: (id) =>
    set((s) => {
      if (!s.overrides.has(id)) return s
      const overrides = new Map(s.overrides)
      overrides.delete(id)
      return { overrides }
    }),
  prune: (drawn, viewFetchedAt) =>
    set((s) => {
      const stale = [...s.overrides].filter(([id, o]) => {
        if (o.ackAt == null || o.ackAt >= viewFetchedAt) return false
        const at = drawn.get(id)
        const agrees = at != null && Math.abs(at.x - o.x) <= 2 && Math.abs(at.y - o.y) <= 2
        return agrees || viewFetchedAt - o.ackAt > OVERRIDE_TTL_MS
      })
      if (stale.length === 0) return s
      const overrides = new Map(s.overrides)
      for (const [id] of stale) overrides.delete(id)
      return { overrides }
    }),
}))

/**
 * What is drawn on the open page, with its own undo and redo. Edits land here at once and are saved
 * a moment later by `services/layout.service.ts`; the graph store never sees them.
 */
import { create } from 'zustand'

import {
  add,
  copyOf,
  type Drawing,
  EMPTY,
  fitsCaps,
  isDrawing,
  pasted,
  type Rects,
  settle,
  withGroups,
} from './document'

/** One page's drawing: `arc_…/default`. */
export type DrawingKey = string
export const drawingKey = (arcId: string, page: string): DrawingKey => `${arcId}/${page}`

interface Step {
  doc: Drawing
  at: number
}

export interface PageDrawing {
  doc: Drawing
  /** What the server has, at `revision`. */
  saved: Drawing
  revision: number
  past: Step[]
  future: Step[]
}

const UNDO_LIMIT = 100
const PASTE_STEP = 24
const RECENT = 10
const blank: PageDrawing = { doc: EMPTY, saved: EMPTY, revision: 0, past: [], future: [] }

interface DrawingStore {
  pages: Record<DrawingKey, PageDrawing>
  active: DrawingKey | null
  selection: string[]
  /** Icon key → URL, from the view and from the icons picked here. */
  icons: Record<string, string | null>
  /** Icons used lately, newest first. */
  recent: string[]
  clipboard: { content: Drawing; pastes: number } | null
  /** `line`: the next drag on the canvas draws a line. */
  tool: 'select' | 'line'
  /** An item or a line whose text is being typed. */
  editing: string | null
  /** Draw the drawing, or the architecture only. */
  visible: boolean

  open: (key: DrawingKey) => void
  /** The view arrived with what the server has. Local edits that are not saved yet stay. */
  receive: (
    key: DrawingKey,
    drawing: Drawing & { revision: number },
    icons?: Record<string, string | null>,
  ) => void
  /** One undoable edit of the open page. False when it would go over the caps. */
  edit: (change: (doc: Drawing) => Drawing) => boolean
  /** A save finished. Edits made while it was in flight stay to be saved. */
  stored: (key: DrawingKey, saved: Drawing, revision: number) => void
  /** Someone else saved first: `doc` is both people's work, on top of what they saved. */
  rebased: (key: DrawingKey, doc: Drawing, theirs: Drawing, revision: number) => void
  undo: () => void
  redo: () => void
  select: (ids: string[]) => void
  copy: () => void
  /** False when it would go over the caps. */
  paste: () => boolean
  /** Copy the selection next to itself; the clipboard keeps what was in it. */
  duplicate: () => boolean
  setTool: (tool: DrawingStore['tool']) => void
  setEditing: (id: string | null) => void
  setVisible: (visible: boolean) => void
  /** Where an icon picked here is served from. */
  know: (key: string, url: string | null) => void
  used: (icon: string) => void
}

/** Where components are drawn on the open page (set by the canvas). */
let components: Rects = new Map()
export const setComponentRects = (rects: Rects) => {
  components = rects
}
export const componentRects = () => components

const without = (doc: Drawing, ids: string[]) => {
  const there = new Set([...doc.items, ...doc.connectors].map((e) => e.id))
  return ids.filter((id) => there.has(id))
}

export const useDrawing = create<DrawingStore>((set, get) => {
  const put = (key: DrawingKey, page: Partial<PageDrawing>) =>
    set((s) => ({ pages: { ...s.pages, [key]: { ...(s.pages[key] ?? blank), ...page } } }))
  const travel = (from: 'past' | 'future', to: 'past' | 'future') => {
    const { active, pages, selection } = get()
    const page = active ? pages[active] : undefined
    const step = page?.[from].at(-1)
    if (!active || !page || !step) return
    put(active, {
      doc: step.doc,
      [from]: page[from].slice(0, -1),
      [to]: [...page[to], { doc: page.doc, at: Date.now() }],
    })
    set({ selection: without(step.doc, selection), editing: null })
  }
  return {
    pages: {},
    active: null,
    selection: [],
    icons: {},
    recent: [],
    clipboard: null,
    tool: 'select',
    editing: null,
    visible: true,

    open: (key) => {
      if (get().active !== key) set({ active: key, selection: [], tool: 'select', editing: null })
    },
    receive: (key, { revision, items, connectors }, icons) => {
      if (icons && Object.keys(icons).length > 0) set((s) => ({ icons: { ...s.icons, ...icons } }))
      const page = get().pages[key]
      // Our own save echoes back; and with unsaved edits the save finds out and merges.
      if (page && (revision <= page.revision || page.doc !== page.saved)) return
      const doc = { items, connectors }
      // Steps from before someone else's change would take it away again.
      put(key, { doc, saved: doc, revision, past: [], future: [] })
      if (get().active === key) set((s) => ({ selection: without(doc, s.selection) }))
    },
    edit: (change) => {
      const { active, pages } = get()
      if (!active) return false
      const page = pages[active] ?? blank
      const changed = change(page.doc)
      if (changed === page.doc) return true
      if (!fitsCaps(changed)) return false
      put(active, {
        doc: settle(changed, components),
        past: [...page.past, { doc: page.doc, at: Date.now() }].slice(-UNDO_LIMIT),
        future: [],
      })
      return true
    },
    stored: (key, saved, revision) => put(key, { saved, revision }),
    rebased: (key, doc, theirs, revision) =>
      put(key, { doc, saved: theirs, revision, past: [], future: [] }),
    undo: () => travel('past', 'future'),
    redo: () => travel('future', 'past'),
    select: (ids) => {
      const { active, pages, selection } = get()
      const doc = (active && pages[active]?.doc) || EMPTY
      const next = withGroups(doc, ids.filter(isDrawing))
      if (next.length === selection.length && next.every((id) => selection.includes(id))) return
      set({ selection: next })
    },
    copy: () => {
      const { active, pages, selection } = get()
      if (!active || selection.length === 0) return
      const doc = pages[active]?.doc ?? EMPTY
      set({ clipboard: { content: copyOf(doc, new Set(selection), components), pastes: 0 } })
    },
    paste: () => {
      const { clipboard, edit } = get()
      if (!clipboard) return true
      const step = PASTE_STEP * (clipboard.pastes + 1)
      const more = pasted(clipboard.content, { x: step, y: step })
      if (!edit((doc) => add(doc, more))) return false
      set({
        clipboard: { ...clipboard, pastes: clipboard.pastes + 1 },
        selection: [...more.items, ...more.connectors].map((e) => e.id),
      })
      return true
    },
    duplicate: () => {
      const { clipboard, copy, paste } = get()
      copy()
      const done = paste()
      set({ clipboard })
      return done
    },
    setTool: (tool) => set({ tool }),
    setEditing: (editing) => set({ editing }),
    setVisible: (visible) => set({ visible, selection: [], tool: 'select', editing: null }),
    know: (key, url) => {
      if (get().icons[key] !== url) set((s) => ({ icons: { ...s.icons, [key]: url } }))
    },
    used: (key) =>
      set((s) => ({ recent: [key, ...s.recent.filter((k) => k !== key)].slice(0, RECENT) })),
  }
})

/** The open page's drawing. */
export const useOpenDrawing = () => useDrawing((s) => (s.active && s.pages[s.active]) || blank)

/** When the last undoable drawing edit was made (0: none), to order ⌘Z with graph edits. */
export const lastDrawingEdit = (from: 'past' | 'future' = 'past') => {
  const { active, pages } = useDrawing.getState()
  return (active && pages[active]?.[from].at(-1)?.at) || 0
}

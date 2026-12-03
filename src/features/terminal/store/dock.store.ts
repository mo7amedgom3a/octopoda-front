import { create } from 'zustand'

import { useUiPrefs } from '@/stores/ui-prefs.store'

import type { TerminalHandle } from '../components/TerminalPanel'

import { isFinished, nextActive, tabIdFor, type DockTab, type TerminalSource } from '../lib/dock'

interface OpenTab {
  arcId: string
  title: string
  source: TerminalSource
}

interface DockState {
  tabs: DockTab[]
  /** Active tab per architecture. */
  active: Record<string, string | null>
  /** Open (or focus) a tab and show the dock. Returns the tab id. */
  /** `reveal` shows the dock; `activate` selects the tab (both default true). */
  openTab: (tab: OpenTab, options?: { reveal?: boolean; activate?: boolean }) => string
  closeTab: (id: string) => void
  closeTabs: (ids: string[]) => void
  setActive: (arcId: string, id: string) => void
  togglePin: (id: string) => void
  /** Status from the panel; stamps `finishedAt` the first time a tab finishes. */
  report: (id: string, patch: Partial<Pick<DockTab, 'status' | 'scan'>>) => void
}

/**
 * Terminal dock tabs (client state only; sessions themselves live on the node). Not persisted: a
 * reload drops the tabs, and a scan tab would point at a sandbox that is gone.
 */
export const useTerminalDock = create<DockState>()((set, get) => ({
  tabs: [],
  active: {},
  openTab: ({ arcId, title, source }, { reveal = true, activate = true } = {}) => {
    const id = tabIdFor(source)
    if (!get().tabs.some((tab) => tab.id === id)) {
      const tab: DockTab = {
        id,
        arcId,
        title,
        source,
        status: 'connecting',
        scan: 'running',
        pinned: false,
        finishedAt: null,
      }
      set((s) => ({ tabs: [...s.tabs, tab] }))
    }
    if (activate) set((s) => ({ active: { ...s.active, [arcId]: id } }))
    if (reveal) useUiPrefs.getState().setTerminalDockOpen(true)
    return id
  },
  closeTab: (id) => get().closeTabs([id]),
  closeTabs: (ids) =>
    set((s) => {
      let tabs = s.tabs
      const active = { ...s.active }
      for (const id of ids) {
        const tab = tabs.find((t) => t.id === id)
        if (!tab) continue
        const siblings = tabs.filter((t) => t.arcId === tab.arcId)
        if (active[tab.arcId] === id) active[tab.arcId] = nextActive(siblings, id)
        tabs = tabs.filter((t) => t.id !== id)
      }
      return { tabs, active }
    }),
  setActive: (arcId, id) => set((s) => ({ active: { ...s.active, [arcId]: id } })),
  togglePin: (id) =>
    set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t)) })),
  report: (id, patch) =>
    set((s) => ({
      tabs: s.tabs.map((t) => {
        if (t.id !== id) return t
        const next = { ...t, ...patch }
        if (next.finishedAt === null && isFinished(next)) next.finishedAt = Date.now()
        if (next.finishedAt !== null && !isFinished(next)) next.finishedAt = null
        return next
      }),
    })),
}))

/** Tabs of one architecture, in open order. */
export function useArcTabs(arcId: string): DockTab[] {
  const tabs = useTerminalDock((s) => s.tabs)
  return tabs.filter((tab) => tab.arcId === arcId)
}

/** Live terminal handles by tab id, so other features can type into a dock shell. */
const handles = new Map<string, TerminalHandle>()

export function registerTerminal(id: string, handle: TerminalHandle | null) {
  if (handle) handles.set(id, handle)
  else handles.delete(id)
}

/** Type into a tab's shell (only if it takes input right now). Returns whether it was sent. */
export function sendToTerminal(id: string, text: string): boolean {
  return handles.get(id)?.send(text) ?? false
}

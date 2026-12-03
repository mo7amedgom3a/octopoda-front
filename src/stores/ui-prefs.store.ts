import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemePref = 'light' | 'dark' | 'system'

interface UiPrefsState {
  theme: ThemePref
  /** Right studio panel width in px (README §7: 320–420). */
  inspectorWidth: number
  inspectorOpen: boolean
  lastOrgSlug: string | null
  /** Sidebar collapsed to icons on ordinary pages (default expanded). */
  sidebarCollapsed: boolean
  /** Sidebar collapsed on canvas routes, which want the room (default collapsed). */
  canvasSidebarCollapsed: boolean
  /** Terminal dock at the bottom of architecture pages. */
  terminalDockOpen: boolean
  /** Dock height in px (clamped where it renders, to 160 px … 70% of the viewport). */
  terminalDockHeight: number
  setTheme: (theme: ThemePref) => void
  setInspectorWidth: (px: number) => void
  setInspectorOpen: (open: boolean) => void
  setLastOrgSlug: (slug: string | null) => void
  setSidebarCollapsed: (collapsed: boolean, onCanvas: boolean) => void
  setTerminalDockOpen: (open: boolean) => void
  setTerminalDockHeight: (px: number) => void
}

/** UI preferences: theme, panel sizes, last org (persisted per browser). */
export const useUiPrefs = create<UiPrefsState>()(
  persist(
    (set) => ({
      theme: 'system',
      inspectorWidth: 360,
      inspectorOpen: true,
      lastOrgSlug: null,
      sidebarCollapsed: false,
      canvasSidebarCollapsed: true,
      terminalDockOpen: false,
      terminalDockHeight: 280,
      setTheme: (theme) => set({ theme }),
      setInspectorWidth: (px) => set({ inspectorWidth: Math.min(420, Math.max(320, px)) }),
      setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
      setLastOrgSlug: (lastOrgSlug) => set({ lastOrgSlug }),
      setSidebarCollapsed: (collapsed, onCanvas) =>
        set(onCanvas ? { canvasSidebarCollapsed: collapsed } : { sidebarCollapsed: collapsed }),
      setTerminalDockOpen: (terminalDockOpen) => set({ terminalDockOpen }),
      setTerminalDockHeight: (px) => set({ terminalDockHeight: Math.max(160, Math.round(px)) }),
    }),
    { name: 'octopoda-ui-prefs' },
  ),
)

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

/** Resolve the preference to a concrete theme. */
export function resolveTheme(pref: ThemePref): 'light' | 'dark' {
  if (pref !== 'system') return pref
  return darkQuery().matches ? 'dark' : 'light'
}

function apply(pref: ThemePref) {
  document.documentElement.classList.toggle('dark', resolveTheme(pref) === 'dark')
}

/** Keep `.dark` on <html> in sync with the preference and the OS setting. Call once at startup. */
export function initTheme() {
  apply(useUiPrefs.getState().theme)
  useUiPrefs.subscribe((s, prev) => {
    if (s.theme !== prev.theme) apply(s.theme)
  })
  darkQuery().addEventListener('change', () => apply(useUiPrefs.getState().theme))
}

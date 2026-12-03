import type { TerminalMode } from './status'
import type { TerminalScanState, TerminalStatus } from './terminal-socket'

/** What a dock tab is attached to. A `check` is an agent's sandbox tool call, watched read-only. */
export type TerminalSource =
  | { kind: 'scan'; runId: string }
  | { kind: 'shell'; workspaceId: string; session: string }
  | { kind: 'check'; runId: string; toolCallId: string }

export interface DockTab {
  id: string
  /** Tabs belong to one architecture; the dock shows only the current one's. */
  arcId: string
  title: string
  source: TerminalSource
  status: TerminalStatus
  scan: TerminalScanState
  pinned: boolean
  /** When the scan finished or the connection ended (ms), for auto-close. */
  finishedAt: number | null
}

/** Finished scan tabs close themselves after this long unless pinned. */
export const AUTO_CLOSE_MS = 10 * 60_000

export const DOCK_MIN_HEIGHT = 160
export const DOCK_DEFAULT_HEIGHT = 280

/** One tab per scan run; one per shell session. */
/** A scan tab's title: the run id's tail (its head is a timestamp, the same for every run). */
export function scanTabTitle(runId: string): string {
  return `Scan ${runId.slice(-6).toLowerCase()}`
}

/** A check tab's title: what the agent ran (`sandbox_scan` → "Agent scan"). */
export function checkTabTitle(tool: string): string {
  return tool === 'sandbox_scan' ? 'Agent scan' : 'Agent validate'
}

export function tabIdFor(source: TerminalSource): string {
  switch (source.kind) {
    case 'scan':
      return `scan:${source.runId}`
    case 'check':
      return `check:${source.toolCallId}`
    case 'shell':
      return `shell:${source.workspaceId}:${source.session}`
  }
}

export function modeFor(source: TerminalSource): TerminalMode {
  if (source.kind === 'shell') return 'interactive'
  return source.kind === 'check' ? 'view' : 'stream'
}

/** A tab is finished once its scan is done or its connection has ended for good. */
export function isFinished(tab: Pick<DockTab, 'status' | 'scan' | 'source'>): boolean {
  if (tab.status === 'closed' || tab.status === 'error') return true
  return tab.source.kind !== 'shell' && tab.scan === 'done'
}

/** Tabs to close now: finished, unpinned, not a shell, past the grace period. */
export function expiredTabs(tabs: DockTab[], now: number): string[] {
  return tabs
    .filter(
      (tab) =>
        !tab.pinned &&
        tab.source.kind !== 'shell' &&
        tab.finishedAt !== null &&
        now - tab.finishedAt >= AUTO_CLOSE_MS,
    )
    .map((tab) => tab.id)
}

/** After closing `closed`, the tab to show: its right neighbour, else its left, else none. */
export function nextActive(tabs: DockTab[], closed: string): string | null {
  const index = tabs.findIndex((tab) => tab.id === closed)
  const rest = tabs.filter((tab) => tab.id !== closed)
  if (rest.length === 0) return null
  return (rest[Math.min(Math.max(index, 0), rest.length - 1)] ?? rest[0])!.id
}

/** Clamp the drawer height to [min, 70% of the viewport]. */
export function clampDockHeight(px: number, viewport: number): number {
  return Math.round(
    Math.min(Math.max(px, DOCK_MIN_HEIGHT), Math.max(DOCK_MIN_HEIGHT, viewport * 0.7)),
  )
}

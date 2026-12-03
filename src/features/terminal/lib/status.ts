import type { TerminalScanState, TerminalStatus } from './terminal-socket'

/**
 * How a terminal behaves:
 * - `interactive`: a shell the person types into;
 * - `stream`: a scan's shell, read-only until the node reports the scan finished;
 * - `view`: someone else's shell (an agent check), never takes input;
 * - `replay`: saved output, no connection.
 */
export type TerminalMode = 'interactive' | 'stream' | 'view' | 'replay'

/** Whether keystrokes go to the shell right now. */
export function acceptsInput(mode: TerminalMode, scan: TerminalScanState): boolean {
  return mode === 'interactive' || (mode === 'stream' && scan === 'done')
}

/** The few words next to the status dot. */
export function statusLabel(
  mode: TerminalMode,
  status: TerminalStatus,
  scan: TerminalScanState,
  detail?: string,
): string {
  if (mode === 'replay') return 'saved output'
  switch (status) {
    case 'open':
      if (mode === 'interactive') return 'connected'
      if (mode === 'view') return 'watching · read-only'
      return scan === 'done' ? 'interactive' : 'streaming · read-only until it finishes'
    case 'reconnecting':
      return 'reconnecting…'
    case 'error':
      return detail ?? 'unavailable'
    case 'closed':
      return detail ?? 'closed'
    default:
      return detail ?? 'connecting…'
  }
}

/** Dot color for a status (tokens only). */
export function statusDot(mode: TerminalMode, status: TerminalStatus): string {
  if (mode === 'replay') return 'bg-term-muted'
  if (status === 'open') return 'bg-diff-added'
  if (status === 'error') return 'bg-diff-removed'
  if (status === 'closed') return 'bg-term-muted'
  return 'bg-term-muted animate-pulse'
}

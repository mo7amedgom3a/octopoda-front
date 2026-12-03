// Terminal: xterm panel, the dock and its tabs. Public API of this feature.
export {
  TerminalPanel,
  type TerminalHandle,
  type TerminalPanelProps,
} from './components/TerminalPanel'
export { TerminalStatusLine } from './components/TerminalToolbar'
export { DockToggle, TerminalDock } from './components/TerminalDock'
export { registerTerminal, sendToTerminal, useArcTabs, useTerminalDock } from './store/dock.store'
export {
  AUTO_CLOSE_MS,
  checkTabTitle,
  clampDockHeight,
  expiredTabs,
  isFinished,
  modeFor,
  nextActive,
  scanTabTitle,
  tabIdFor,
  type DockTab,
  type TerminalSource,
} from './lib/dock'
export { bufferText, logFileName, toTerminalText } from './lib/log'
export { checkLog, logTailOf, replayFor, SCAN_LOG, scanLog, ticketFor } from './lib/tickets'
export { acceptsInput, statusLabel, type TerminalMode } from './lib/status'
export {
  TerminalSocket,
  terminalUrl,
  type TerminalScanState,
  type TerminalSize,
  type TerminalStatus,
  type TerminalTicket,
  type TerminalUnavailable,
} from './lib/terminal-socket'

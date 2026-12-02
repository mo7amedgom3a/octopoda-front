// Terminal panel (xterm.js) — public API of this feature. Other code imports only from here.
export { TerminalPanel, type TerminalPanelProps } from './components/TerminalPanel'
export {
  TerminalSocket,
  terminalUrl,
  type TerminalScanState,
  type TerminalSize,
  type TerminalStatus,
  type TerminalTicket,
} from './lib/terminal-socket'

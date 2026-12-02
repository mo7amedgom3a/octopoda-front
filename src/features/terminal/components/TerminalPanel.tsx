import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/shared/lib/utils'

import {
  TerminalSocket,
  type TerminalScanState,
  type TerminalStatus,
  type TerminalTicket,
} from '../lib/terminal-socket'

export interface TerminalPanelProps {
  /** Mints a fresh single-use ticket for every connection attempt. */
  getTicket: () => Promise<TerminalTicket>
  ariaLabel?: string
  className?: string
  onStatus?: (status: TerminalStatus, detail?: string) => void
  onScanState?: (state: TerminalScanState) => void
}

const THEME = {
  background: '#121110',
  foreground: '#e8e4de',
  cursor: '#f0b35b',
  selectionBackground: '#3a3630',
  black: '#121110',
  red: '#e5645a',
  green: '#5fbf87',
  yellow: '#e0b45c',
  blue: '#6f9fe6',
  magenta: '#b98bea',
  cyan: '#67c1c1',
  white: '#e8e4de',
  brightBlack: '#6f6a63',
  brightRed: '#f07b70',
  brightGreen: '#7bd3a2',
  brightYellow: '#f2c86f',
  brightBlue: '#8fb7f2',
  brightMagenta: '#cda7f5',
  brightCyan: '#8ad4d4',
  brightWhite: '#fbf8f2',
} as const

/**
 * xterm.js panel attached to one live scan shell. Output streams while the scan runs; stdin is
 * enabled once the node reports the scan finished, so the shell stays usable for inspection.
 */
export function TerminalPanel({
  getTicket,
  ariaLabel = 'Sandbox terminal',
  className,
  onStatus,
  onScanState,
}: TerminalPanelProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const getTicketRef = useRef(getTicket)
  const onStatusRef = useRef(onStatus)
  const onScanStateRef = useRef(onScanState)

  // Keep the long-lived socket pointed at the latest callbacks without reconnecting.
  useEffect(() => {
    getTicketRef.current = getTicket
    onStatusRef.current = onStatus
    onScanStateRef.current = onScanState
  }, [getTicket, onStatus, onScanState])

  const [status, setStatus] = useState<TerminalStatus>('connecting')
  const [scanState, setScanState] = useState<TerminalScanState>('running')

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontFamily: "'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      lineHeight: 1.35,
      scrollback: 5000,
      convertEol: false,
      disableStdin: true,
      theme: THEME,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host)
    const fitNow = () => {
      try {
        fit.fit()
      } catch {
        // hidden or zero-sized container; the observer retries on layout
      }
    }
    fitNow()
    const size = { cols: term.cols, rows: term.rows }
    let interactive = false

    const socket = new TerminalSocket({
      getTicket: () => getTicketRef.current(),
      onData: (data) => term.write(data),
      onConnected: () => {
        // Every connection replays the full scrollback so a reconnect never leaves holes.
        term.reset()
        fitNow()
      },
      onStatus: (next, detail) => {
        setStatus(next)
        onStatusRef.current?.(next, detail)
      },
      onScanState: (next) => {
        setScanState(next)
        interactive = next === 'done'
        term.options.disableStdin = !interactive
        onScanStateRef.current?.(next)
        if (interactive) term.focus()
      },
      onExit: (code) => {
        term.writeln(
          `\r\n\x1b[90m[shell exited${code == null ? '' : ` with code ${code}`}]\x1b[0m`,
        )
      },
    })

    const data = term.onData((chunk) => {
      if (interactive) socket.send(new TextEncoder().encode(chunk))
    })
    const resize = term.onResize(({ cols, rows }) => socket.resize({ cols, rows }))
    const observer = new ResizeObserver(() => fitNow())
    observer.observe(host)
    socket.start(size)

    return () => {
      observer.disconnect()
      data.dispose()
      resize.dispose()
      socket.stop()
      term.dispose()
    }
  }, [])

  return (
    <div
      className={cn('relative overflow-hidden rounded-md bg-[#121110]', className)}
      data-testid="scan-terminal"
      data-state={status}
      data-scan={scanState}
    >
      <div
        ref={hostRef}
        role="group"
        aria-label={ariaLabel}
        className="h-full w-full px-2 py-1.5 [&_.xterm]:h-full"
      />
    </div>
  )
}

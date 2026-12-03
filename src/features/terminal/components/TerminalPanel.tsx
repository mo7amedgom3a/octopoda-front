import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { toast } from 'sonner'

import { cn } from '@/shared/lib/utils'

import { bufferText, logFileName, toTerminalText } from '../lib/log'
import { acceptsInput, type TerminalMode } from '../lib/status'
import {
  TerminalSocket,
  type TerminalScanState,
  type TerminalStatus,
  type TerminalTicket,
} from '../lib/terminal-socket'
import { terminalTheme } from '../lib/theme'
import { TerminalFind, TerminalToolbar } from './TerminalToolbar'

/** Imperative handle: quick-command chips type into the shell through it. */
export interface TerminalHandle {
  /** Send text as if typed (only while the terminal takes input). Returns whether it was sent. */
  send: (text: string) => boolean
  focus: () => void
}

export interface TerminalPanelProps {
  mode: TerminalMode
  /** Mints a fresh single-use ticket for every connection attempt. Unused in `replay`. */
  getTicket?: () => Promise<TerminalTicket>
  /** Saved output for `replay`. */
  log?: string
  /**
   * Saved output fetched on demand: `replay` mode loads it on mount, and a live mode falls back
   * to it when the shell is gone (the sandbox closed, or no node terminal here). `null` = none.
   */
  getReplay?: () => Promise<string | null>
  /** Names the download and the toolbar (e.g. "Scan run_12"). */
  title?: string
  ariaLabel?: string
  className?: string
  /** Shown as the root's data-testid (the scan e2e looks for `scan-terminal`). */
  testId?: string
  /** Hide the toolbar (the inline scan view keeps its own header). */
  toolbar?: boolean
  /** Visible right now: refit and focus when it becomes visible (dock tabs stay mounted). */
  active?: boolean
  onPopOut?: () => void
  /**
   * A scan that finishes while this panel is not visible lets go of its sandbox (a node slot) and
   * shows the saved output instead. A visible one stays live so the person can use the shell.
   */
  releaseWhenDone?: boolean
  onStatus?: (status: TerminalStatus, detail?: string) => void
  onScanState?: (state: TerminalScanState) => void
  ref?: Ref<TerminalHandle>
}

const encoder = new TextEncoder()

/** A scan tab can open before its sandbox exists: retry this often, this many times (~1 min). */
const SANDBOX_WAIT_MS = 3_000
const MAX_SANDBOX_WAITS = 20
/** Without a live terminal, poll for the saved output this often, this many times (~5 min). */
const LOG_POLL_MS = 5_000
const MAX_LOG_POLLS = 60

/** ⌃` toggles the dock: let it bubble instead of reaching the shell. */
function isDockToggle(e: KeyboardEvent) {
  return e.ctrlKey && (e.code === 'Backquote' || e.key === '`')
}

/** ⌘F, or Ctrl+Shift+F (plain Ctrl+F is "forward a character" in a shell). */
function isFind(e: KeyboardEvent) {
  const f = e.key.toLowerCase() === 'f'
  return f && (e.metaKey || (e.ctrlKey && e.shiftKey))
}

/**
 * xterm.js panel for one sandbox shell, a scan's shell, someone else's shell, or saved output.
 * See `TerminalMode` for how each behaves. The toolbar carries status, find, copy, clear,
 * download and pop-out.
 */
export function TerminalPanel({
  mode,
  getTicket,
  log,
  getReplay,
  title = 'Terminal',
  ariaLabel = 'Sandbox terminal',
  className,
  testId = 'terminal',
  toolbar = true,
  active = true,
  onPopOut,
  releaseWhenDone = false,
  onStatus,
  onScanState,
  ref,
}: TerminalPanelProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const searchRef = useRef<SearchAddon | null>(null)
  const socketRef = useRef<TerminalSocket | null>(null)
  const inputRef = useRef(false)
  const getTicketRef = useRef(getTicket)
  const getReplayRef = useRef(getReplay)
  const activeRef = useRef(active)
  const releaseRef = useRef(releaseWhenDone)
  const onStatusRef = useRef(onStatus)
  const onScanStateRef = useRef(onScanState)

  // Keep the long-lived socket pointed at the latest callbacks without reconnecting.
  useEffect(() => {
    getTicketRef.current = getTicket
    getReplayRef.current = getReplay
    activeRef.current = active
    releaseRef.current = releaseWhenDone
    onStatusRef.current = onStatus
    onScanStateRef.current = onScanState
  }, [getTicket, getReplay, active, releaseWhenDone, onStatus, onScanState])

  const [status, setStatus] = useState<TerminalStatus>(mode === 'replay' ? 'closed' : 'connecting')
  const [detail, setDetail] = useState<string | undefined>()
  const [scanState, setScanState] = useState<TerminalScanState>('running')
  const [latency, setLatency] = useState<number | null>(null)
  const [finding, setFinding] = useState(false)
  // The live shell was gone and its saved output is shown instead.
  const [replayed, setReplayed] = useState(false)
  const shownMode: TerminalMode = replayed ? 'replay' : mode

  useImperativeHandle(
    ref,
    () => ({
      send: (text) => {
        if (!inputRef.current || !socketRef.current) return false
        socketRef.current.send(encoder.encode(text))
        termRef.current?.focus()
        return true
      },
      focus: () => termRef.current?.focus(),
    }),
    [],
  )

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const term = new Terminal({
      cursorBlink: mode === 'interactive',
      cursorStyle: 'bar',
      cursorInactiveStyle: 'none',
      fontFamily: "'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      lineHeight: 1.35,
      scrollback: 10_000,
      convertEol: false,
      disableStdin: !acceptsInput(mode, 'running'),
      theme: terminalTheme(),
      allowProposedApi: true, // the search addon's match decorations
    })
    const fit = new FitAddon()
    const search = new SearchAddon()
    term.loadAddon(fit)
    term.loadAddon(search)
    term.loadAddon(new WebLinksAddon())
    term.attachCustomKeyEventHandler((e) => {
      if (isDockToggle(e)) return false
      if (e.type === 'keydown' && isFind(e)) {
        e.preventDefault()
        setFinding(true)
        return false
      }
      return true
    })
    term.open(host)
    termRef.current = term
    fitRef.current = fit
    searchRef.current = search
    const fitNow = () => {
      try {
        fit.fit()
      } catch {
        // hidden or zero-sized container; the observer retries on layout
      }
    }
    fitNow()
    const observer = new ResizeObserver(() => fitNow())
    observer.observe(host)

    // Write saved output (live fallback or lazy replay). Resolves false when there is none.
    let disposed = false
    const showSaved = async () => {
      const fetchLog = getReplayRef.current
      if (!fetchLog) return false
      const text = await fetchLog().catch(() => null)
      if (disposed || text == null) return false
      term.reset()
      term.write(toTerminalText(text))
      return true
    }

    if (mode === 'replay') {
      return () => {
        disposed = true
        observer.disconnect()
        term.dispose()
        termRef.current = null
      }
    }

    inputRef.current = acceptsInput(mode, 'running')
    let waits = 0
    let retry: ReturnType<typeof setTimeout> | null = null
    const socket = new TerminalSocket({
      getTicket: () => {
        const mint = getTicketRef.current
        return mint ? mint() : Promise.reject(new Error('This terminal has no connection.'))
      },
      onData: (data) => term.write(data),
      onConnected: () => {
        // Every connection replays the full scrollback so a reconnect never leaves holes.
        term.reset()
        fitNow()
      },
      onStatus: (next, why) => {
        setStatus(next)
        setDetail(why)
        onStatusRef.current?.(next, why)
      },
      onScanState: (next) => {
        if (next === 'done' && releaseRef.current && !activeRef.current) {
          release()
          return
        }
        setScanState(next)
        inputRef.current = acceptsInput(mode, next)
        term.options.disableStdin = !inputRef.current
        onScanStateRef.current?.(next)
        if (inputRef.current) term.focus()
      },
      onLatency: setLatency,
      onUnavailable: (reason) => {
        inputRef.current = false
        term.options.disableStdin = true
        const waiting = (why: string) => {
          setStatus('connecting')
          setDetail(why)
          onStatusRef.current?.('connecting', why)
        }
        const giveUp = () => {
          setStatus('closed')
          setDetail('The sandbox is closed.')
          onStatusRef.current?.('closed', 'The sandbox is closed.')
        }
        const showReplay = () => {
          setReplayed(true)
          setStatus('closed')
          setDetail(undefined)
          onStatusRef.current?.('closed', 'saved output')
        }
        // No live terminal on this deployment: the saved output is all there will be, so wait
        // for it (a scan takes a few minutes at most) without asking for more tickets.
        if (reason === 'unsupported') {
          let polls = 0
          const poll = () => {
            void showSaved().then((shown) => {
              if (disposed) return
              if (shown) return showReplay()
              if (mode === 'interactive' || polls++ >= MAX_LOG_POLLS) return giveUp()
              waiting('live output is not available here; the saved output appears when it ends')
              retry = setTimeout(poll, LOG_POLL_MS)
            })
          }
          poll()
          return
        }
        void showSaved().then((shown) => {
          if (disposed) return
          if (shown) return showReplay()
          // No saved output yet on a stream or a view: the sandbox is still starting (the tab can
          // open before the node registers it). Wait for it instead of giving up.
          if (mode !== 'interactive' && waits < MAX_SANDBOX_WAITS) {
            waits += 1
            waiting('waiting for the sandbox')
            retry = setTimeout(() => {
              if (!disposed) socket.start({ cols: term.cols, rows: term.rows })
            }, SANDBOX_WAIT_MS)
            return
          }
          giveUp()
        })
      },
      onExit: (code) => {
        term.writeln(`\r\n\x1b[90m[shell exited${code == null ? '' : ` with code ${code}`}]\x1b[0m`)
      },
    })
    socketRef.current = socket

    // Let go of a finished scan's sandbox; its saved output appears once the run is stored.
    const release = () => {
      setScanState('done')
      onScanStateRef.current?.('done')
      inputRef.current = false
      term.options.disableStdin = true
      socket.stop()
      let tries = 0
      const poll = () => {
        void showSaved().then((shown) => {
          if (disposed) return
          if (shown) {
            setReplayed(true)
            setDetail(undefined)
            onStatusRef.current?.('closed', 'saved output')
          } else if (tries++ < 10) {
            retry = setTimeout(poll, 2_000)
          }
        })
      }
      poll()
    }

    const data = term.onData((chunk) => {
      if (inputRef.current) socket.send(encoder.encode(chunk))
    })
    const resize = term.onResize(({ cols, rows }) => socket.resize({ cols, rows }))
    socket.start({ cols: term.cols, rows: term.rows })

    return () => {
      disposed = true
      if (retry) clearTimeout(retry)
      observer.disconnect()
      data.dispose()
      resize.dispose()
      socket.stop()
      socketRef.current = null
      term.dispose()
      termRef.current = null
    }
  }, [mode])

  // Saved output: write it whenever it changes.
  useEffect(() => {
    const term = termRef.current
    if (mode !== 'replay' || !term) return
    term.reset()
    term.write(toTerminalText(log ?? ''))
  }, [mode, log])

  // Saved output fetched on demand (no `log` given).
  useEffect(() => {
    const term = termRef.current
    if (mode !== 'replay' || log !== undefined || !getReplay || !term) return
    let cancelled = false
    term.reset()
    term.write('\x1b[90mLoading the saved output…\x1b[0m')
    getReplay()
      .catch(() => null)
      .then((text) => {
        if (cancelled) return
        term.reset()
        term.write(
          text == null ? '\x1b[90mNo saved output for this run.\x1b[0m' : toTerminalText(text),
        )
      })
    return () => {
      cancelled = true
    }
  }, [mode, log, getReplay])

  // A dock tab coming back into view: refit (it was display:none) and take focus.
  useEffect(() => {
    if (!active) return
    const frame = requestAnimationFrame(() => {
      try {
        fitRef.current?.fit()
      } catch {
        // still hidden
      }
      if (inputRef.current) termRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [active])

  async function copyAll() {
    const term = termRef.current
    if (!term) return
    const text = bufferText(term)
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Terminal output copied.')
    } catch {
      toast.error('The browser blocked the clipboard. Use Download instead.')
    }
  }

  function download() {
    const term = termRef.current
    if (!term) return
    const url = URL.createObjectURL(new Blob([bufferText(term)], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = logFileName(title)
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className={cn(
        'bg-term-bg text-term-fg relative flex min-h-0 flex-col overflow-hidden rounded-md',
        className,
      )}
      data-testid={testId}
      data-state={status}
      data-scan={scanState}
      data-mode={shownMode}
    >
      {toolbar && (
        <TerminalToolbar
          mode={shownMode}
          status={status}
          scan={scanState}
          detail={detail}
          latency={status === 'open' ? latency : null}
          finding={finding}
          onFind={() => setFinding((open) => !open)}
          onCopy={() => void copyAll()}
          onClear={shownMode === 'interactive' ? () => termRef.current?.clear() : undefined}
          onDownload={download}
          onPopOut={onPopOut}
        />
      )}
      {finding && (
        <TerminalFind
          onNext={(query) => searchRef.current?.findNext(query)}
          onPrevious={(query) => searchRef.current?.findPrevious(query)}
          onClose={() => {
            searchRef.current?.clearDecorations()
            setFinding(false)
            termRef.current?.focus()
          }}
        />
      )}
      <div
        ref={hostRef}
        role="group"
        aria-label={ariaLabel}
        className="min-h-0 w-full flex-1 px-2 py-1.5 [&_.xterm]:h-full"
      />
    </div>
  )
}

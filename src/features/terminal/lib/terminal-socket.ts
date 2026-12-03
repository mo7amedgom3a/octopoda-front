/**
 * WebSocket client for a live sandbox terminal.
 *
 * The browser cannot set an Authorization header on a WebSocket, so every (re)connect mints a
 * fresh, single-use Ed25519 ticket and offers it as the `ticket.<jwt>` subprotocol. The server
 * speaks the same protocol as the execution gateway: binary frames carry terminal bytes, text
 * frames carry JSON control (`connected`, `scan`, `exit`, `pong`).
 */
import { isApiError } from '@/shared/api/errors'
import { wsBase } from '@/shared/config/env'

export type TerminalStatus = 'connecting' | 'open' | 'reconnecting' | 'closed' | 'error'
export type TerminalScanState = 'running' | 'done'
/** `closed`: the node has no sandbox for it (yet, or any more). `unsupported`: no live terminal here. */
export type TerminalUnavailable = 'closed' | 'unsupported'

export interface TerminalTicket {
  ticket: string
  path: string
  url: string | null
  protocol: string
}

export interface TerminalSize {
  cols: number
  rows: number
}

interface Options {
  getTicket: () => Promise<TerminalTicket>
  onData: (data: Uint8Array) => void
  onConnected?: (resumed: boolean) => void
  onStatus?: (status: TerminalStatus, detail?: string) => void
  onScanState?: (state: TerminalScanState) => void
  onLatency?: (ms: number) => void
  onExit?: (code: number | null) => void
  /**
   * The live shell is gone (the node closed it, or this deployment has no node terminal). When
   * given, it replaces the "closed" status so the caller can show saved output instead.
   */
  onUnavailable?: (reason: TerminalUnavailable) => void
  /** Injected for tests. */
  WebSocketImpl?: typeof WebSocket
  maxAttempts?: number
}

const PING_MS = 15_000
const MAX_ATTEMPTS = 8
const MAX_BACKOFF_MS = 8_000

const CLOSE_UNAUTHORIZED = 4401
const CLOSE_NOT_READY = 4409
const CLOSE_LIMIT = 4429

interface ControlFrame {
  type?: string
  session_id?: string
  resumed?: boolean
  status?: TerminalScanState
  code?: number | null
}

/** Absolute WebSocket URL for a ticket: the node URL when present, else the API origin. */
export function terminalUrl(ticket: TerminalTicket, size: TerminalSize, session?: string | null) {
  const path = ticket.path.startsWith('/') ? ticket.path : `/${ticket.path}`
  const url = new URL(ticket.url ?? `${wsBase}${path}`)
  url.searchParams.set('cols', String(size.cols))
  url.searchParams.set('rows', String(size.rows))
  if (session) url.searchParams.set('session', session)
  return url.toString()
}

export class TerminalSocket {
  private readonly opts: Options
  private readonly WS: typeof WebSocket
  private ws: WebSocket | null = null
  private attempt = 0
  private stopped = false
  private sessionId: string | null = null
  private size: TerminalSize = { cols: 100, rows: 30 }
  private ping: ReturnType<typeof setInterval> | null = null
  private pingSent = 0
  private retry: ReturnType<typeof setTimeout> | null = null

  constructor(opts: Options) {
    this.opts = opts
    this.WS = opts.WebSocketImpl ?? WebSocket
  }

  start(size: TerminalSize) {
    this.size = size
    this.stopped = false
    void this.connect()
  }

  stop() {
    if (this.stopped) return
    this.stopped = true
    this.clearTimers()
    // Tell the gateway to end the shell now (not keep it for a reconnect), freeing its slot.
    this.control({ type: 'close' })
    this.ws?.close(1000, 'closed by the user')
    this.ws = null
    this.opts.onStatus?.('closed')
  }

  resize(size: TerminalSize) {
    this.size = size
    this.control({ type: 'resize', cols: size.cols, rows: size.rows })
  }

  send(data: Uint8Array) {
    // TS 6 types a Uint8Array view as ArrayBufferLike; the DOM accepts the view at runtime.
    if (this.ws?.readyState === this.WS.OPEN) this.ws.send(data as unknown as BufferSource)
  }

  private clearTimers() {
    if (this.ping) clearInterval(this.ping)
    if (this.retry) clearTimeout(this.retry)
    this.ping = this.retry = null
  }

  private status(status: TerminalStatus, detail?: string) {
    this.opts.onStatus?.(status, detail)
  }

  private async connect() {
    if (this.stopped) return
    this.status(this.attempt > 0 ? 'reconnecting' : 'connecting')
    let ticket: TerminalTicket
    try {
      ticket = await this.opts.getTicket()
    } catch (error) {
      if (this.stopped) return
      // 409: the run has no live terminal here (finished, or scans don't run on a node).
      if (this.opts.onUnavailable && isApiError(error) && error.isConflict) {
        this.stopped = true
        this.opts.onUnavailable('unsupported')
        return
      }
      this.status(
        'error',
        error instanceof Error ? error.message : 'The terminal ticket could not be issued.',
      )
      return
    }
    if (this.stopped) return

    let socket: WebSocket
    try {
      socket = new this.WS(terminalUrl(ticket, this.size, this.sessionId), [
        ticket.protocol,
        `ticket.${ticket.ticket}`,
      ])
    } catch {
      this.status('error', 'The sandbox terminal address is invalid.')
      return
    }
    socket.binaryType = 'arraybuffer'
    this.ws = socket

    socket.onopen = () => {
      if (this.ws !== socket) return
      this.attempt = 0
      this.status('open')
      this.control({ type: 'resize', cols: this.size.cols, rows: this.size.rows })
      this.startPing()
    }

    socket.onmessage = (event: MessageEvent) => {
      if (this.ws !== socket) return
      if (typeof event.data !== 'string') {
        if (event.data instanceof ArrayBuffer) {
          this.opts.onData(new Uint8Array(event.data))
        } else if (event.data instanceof Blob) {
          void event.data.arrayBuffer().then((raw) => this.opts.onData(new Uint8Array(raw)))
        }
        return
      }
      this.handleControl(event.data)
    }

    socket.onclose = (event: CloseEvent) => {
      if (this.ping) clearInterval(this.ping)
      this.ping = null
      if (this.ws !== socket) return
      this.ws = null
      if (this.stopped) return
      if (event.code === CLOSE_NOT_READY) {
        this.stopped = true
        if (this.opts.onUnavailable) this.opts.onUnavailable('closed')
        else this.status('closed', 'The sandbox is closed.')
        return
      }
      if (event.code === CLOSE_LIMIT) {
        this.stopped = true
        this.status('error', 'Too many terminal sessions are open.')
        return
      }
      if (event.code === 1000) {
        this.stopped = true
        this.status('closed', event.reason || undefined)
        return
      }
      if (event.code === CLOSE_UNAUTHORIZED && this.attempt >= 1) {
        this.stopped = true
        this.status('error', 'The terminal ticket was rejected.')
        return
      }
      this.scheduleReconnect()
    }
    socket.onerror = () => {
      // onclose follows and decides whether to retry.
    }
  }

  private handleControl(raw: string) {
    let frame: ControlFrame
    try {
      frame = JSON.parse(raw) as ControlFrame
    } catch {
      return
    }
    if (frame.type === 'connected') {
      this.sessionId = frame.session_id ?? null
      this.opts.onConnected?.(Boolean(frame.resumed))
      return
    }
    if (frame.type === 'scan' && (frame.status === 'running' || frame.status === 'done')) {
      this.opts.onScanState?.(frame.status)
      return
    }
    if (frame.type === 'pong') {
      this.opts.onLatency?.(Date.now() - this.pingSent)
      return
    }
    if (frame.type === 'exit') {
      this.opts.onExit?.(frame.code ?? null)
      this.stopped = true
      this.clearTimers()
      this.ws?.close(1000)
      this.status('closed', 'The shell exited.')
    }
  }

  private scheduleReconnect() {
    this.attempt += 1
    if (this.attempt > (this.opts.maxAttempts ?? MAX_ATTEMPTS)) {
      this.stopped = true
      this.status('error', 'The terminal connection was lost.')
      return
    }
    const delay = Math.min(MAX_BACKOFF_MS, 400 * 2 ** this.attempt) * (0.8 + Math.random() * 0.4)
    this.status('reconnecting', `retrying in ${(delay / 1000).toFixed(1)} s`)
    this.retry = setTimeout(() => void this.connect(), delay)
  }

  private startPing() {
    if (this.ping) clearInterval(this.ping)
    this.ping = setInterval(() => {
      this.pingSent = Date.now()
      this.control({ type: 'ping' })
    }, PING_MS)
  }

  private control(message: Record<string, unknown>) {
    if (this.ws?.readyState === this.WS.OPEN) this.ws.send(JSON.stringify(message))
  }
}

/**
 * Realtime socket for one architecture (backend app/api/realtime.py).
 *
 * Flow: `POST /v1/ws/ticket {architecture}` → 60 s ticket → `WS /v1/ws?ticket=…` → `hello`, then
 * every outbox event as `{id, type, ts, architectureId, revision, payload}`.
 * Delivery is at-least-once, so events are deduped by `id`. On every reconnect the consumer is told
 * (`onResync`) so it can refetch: events sent while we were away are not replayed.
 */
import { wsBase } from '@/shared/config/env'

import { createWsTicketV1WsTicketPost, unwrap } from './sdk'

export interface RealtimeEvent<P = Record<string, unknown>> {
  id: string
  type: string
  ts: string
  architectureId: string | null
  revision: number | null
  payload: P
}

export type SocketStatus = 'connecting' | 'open' | 'reconnecting' | 'closed'

interface Options {
  onEvent: (event: RealtimeEvent) => void
  /** Called after a reconnect (not the first connect): refetch what may have been missed. */
  onResync?: () => void
  onStatus?: (status: SocketStatus) => void
  /** Injected for tests. */
  getTicket?: (architectureId: string) => Promise<string>
  WebSocketImpl?: typeof WebSocket
}

const WS_UNAUTHORIZED = 4401
const PING_MS = 25_000
const MAX_BACKOFF_MS = 15_000
const SEEN_LIMIT = 1000

async function defaultTicket(architectureId: string) {
  const out = await unwrap(
    createWsTicketV1WsTicketPost({ body: { architecture: architectureId }, throwOnError: true }),
  )
  return out.ticket
}

/** Bounded set of recently seen event ids. */
export class SeenIds {
  private readonly ids = new Set<string>()
  private readonly limit: number
  constructor(limit = SEEN_LIMIT) {
    this.limit = limit
  }
  /** True the first time an id is seen. */
  add(id: string): boolean {
    if (this.ids.has(id)) return false
    this.ids.add(id)
    if (this.ids.size > this.limit) {
      const oldest = this.ids.values().next().value
      if (oldest !== undefined) this.ids.delete(oldest)
    }
    return true
  }
}

export class ArchitectureSocket {
  private ws: WebSocket | null = null
  private attempt = 0
  private connectedOnce = false
  private stopped = false
  private ping: ReturnType<typeof setInterval> | null = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private readonly seen = new SeenIds()
  private readonly getTicket: (architectureId: string) => Promise<string>
  private readonly WS: typeof WebSocket
  readonly architectureId: string
  private readonly opts: Options

  constructor(architectureId: string, opts: Options) {
    this.architectureId = architectureId
    this.opts = opts
    this.getTicket = opts.getTicket ?? defaultTicket
    this.WS = opts.WebSocketImpl ?? WebSocket
  }

  start() {
    this.stopped = false
    void this.connect()
  }

  stop() {
    this.stopped = true
    this.clearTimers()
    this.ws?.close(1000)
    this.ws = null
    this.opts.onStatus?.('closed')
  }

  private clearTimers() {
    if (this.ping) clearInterval(this.ping)
    if (this.retry) clearTimeout(this.retry)
    this.ping = this.retry = null
  }

  private async connect() {
    this.opts.onStatus?.(this.connectedOnce ? 'reconnecting' : 'connecting')
    let ticket: string
    try {
      ticket = await this.getTicket(this.architectureId)
    } catch {
      return this.scheduleReconnect()
    }
    if (this.stopped) return
    const url = new URL('/v1/ws', wsBase)
    url.searchParams.set('ticket', ticket)
    const ws = new this.WS(url.toString())
    this.ws = ws

    ws.onmessage = (msg) => {
      let data: unknown
      try {
        data = JSON.parse(String(msg.data))
      } catch {
        return
      }
      if (!data || typeof data !== 'object') return
      const frame = data as { type?: string; id?: string }
      if (frame.type === 'hello') {
        const wasReconnect = this.connectedOnce
        this.connectedOnce = true
        this.attempt = 0
        this.opts.onStatus?.('open')
        if (wasReconnect) this.opts.onResync?.()
        return
      }
      if (frame.type === 'pong' || frame.type === 'ack' || frame.type === 'error') return
      if (typeof frame.id !== 'string' || !this.seen.add(frame.id)) return
      this.opts.onEvent(data as RealtimeEvent)
    }

    ws.onopen = () => {
      this.ping = setInterval(() => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'ping' }))
      }, PING_MS)
    }

    ws.onclose = (ev) => {
      if (this.ping) clearInterval(this.ping)
      this.ping = null
      if (this.stopped || this.ws !== ws) return
      // A bad/expired ticket gets a fresh one on the next attempt; no extra handling needed.
      this.scheduleReconnect(ev.code === WS_UNAUTHORIZED)
    }
  }

  private scheduleReconnect(immediate = false) {
    if (this.stopped) return
    this.opts.onStatus?.('reconnecting')
    const delay =
      immediate && this.attempt === 0 ? 0 : Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.attempt)
    this.attempt += 1
    // ±20% jitter so many tabs don't reconnect in lockstep.
    this.retry = setTimeout(() => void this.connect(), delay * (0.8 + Math.random() * 0.4))
  }
}

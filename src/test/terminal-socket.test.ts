import { TerminalSocket, terminalUrl, type TerminalTicket } from '@/features/terminal'
import { ApiError } from '@/shared/api/errors'

class FakeSocket {
  static instances: FakeSocket[] = []
  static OPEN = 1
  readonly OPEN = 1
  readyState = 0
  binaryType = 'blob'
  readonly url: string
  readonly protocols: string[]
  sent: unknown[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(url: string, protocols?: string[]) {
    this.url = url
    this.protocols = protocols ?? []
    FakeSocket.instances.push(this)
  }

  send(data: unknown) {
    this.sent.push(data)
  }

  close() {
    this.readyState = 3
  }

  open() {
    this.readyState = 1
    this.onopen?.()
  }

  receive(data: unknown) {
    this.onmessage?.({ data })
  }

  drop(code = 1006, reason = '') {
    this.readyState = 3
    this.onclose?.({ code, reason })
  }
}

const ticket: TerminalTicket = {
  ticket: 'tkt.one',
  path: '/exec/v1/scans/ws_0123456789ABCDEFGHJKMNPQRS/terminal',
  url: 'ws://exec.test/exec/v1/scans/ws_0123456789ABCDEFGHJKMNPQRS/terminal',
  protocol: 'octopoda.terminal.v1',
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

function build(overrides: Partial<ConstructorParameters<typeof TerminalSocket>[0]> = {}) {
  const statuses: string[] = []
  const socket = new TerminalSocket({
    getTicket: async () => ticket,
    onData: () => {},
    onStatus: (status) => statuses.push(status),
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
    ...overrides,
  })
  return { socket, statuses }
}

describe('terminalUrl', () => {
  it('keeps the node URL and adds the terminal size', () => {
    const url = new URL(terminalUrl(ticket, { cols: 120, rows: 40 }))
    expect(url.protocol).toBe('ws:')
    expect(url.host).toBe('exec.test')
    expect(url.searchParams.get('cols')).toBe('120')
    expect(url.searchParams.get('rows')).toBe('40')
  })

  it('falls back to the API origin when the node URL is absent', () => {
    const url = terminalUrl({ ...ticket, url: null }, { cols: 80, rows: 24 })
    expect(url.startsWith('ws://')).toBe(true)
    expect(url).toContain(ticket.path)
  })
})

describe('TerminalSocket', () => {
  beforeEach(() => {
    FakeSocket.instances = []
  })

  it('offers the ticket as a subprotocol and streams both frames', async () => {
    const onData = vi.fn()
    const onConnected = vi.fn()
    const onScan = vi.fn()
    const { socket } = build({ onData, onConnected, onScanState: onScan })
    socket.start({ cols: 100, rows: 30 })
    await flush()

    const fake = FakeSocket.instances[0]!
    expect(fake.protocols).toEqual(['octopoda.terminal.v1', 'ticket.tkt.one'])
    expect(fake.url).toContain('cols=100')
    expect(fake.binaryType).toBe('arraybuffer')

    fake.open()
    fake.receive(JSON.stringify({ type: 'connected', session_id: 'ws_1', resumed: false }))
    fake.receive(new Uint8Array([104, 105]).buffer)
    fake.receive(JSON.stringify({ type: 'scan', status: 'done' }))

    expect(onConnected).toHaveBeenCalledWith(false)
    expect(onData).toHaveBeenCalledWith(new Uint8Array([104, 105]))
    expect(onScan).toHaveBeenCalledWith('done')
    socket.stop()
  })

  it('sends input and resize only while the socket is open', async () => {
    const { socket } = build()
    socket.start({ cols: 80, rows: 24 })
    await flush()
    const fake = FakeSocket.instances[0]!
    socket.send(new Uint8Array([1]))
    socket.resize({ cols: 120, rows: 40 })
    expect(fake.sent).toHaveLength(0)

    fake.open()
    socket.send(new Uint8Array([1]))
    socket.resize({ cols: 120, rows: 40 })
    expect(fake.sent.some((data) => data instanceof Uint8Array)).toBe(true)
    const resizes = fake.sent
      .filter((data) => typeof data === 'string')
      .map((data) => JSON.parse(String(data)))
      .filter((data) => data.type === 'resize')
    expect(resizes.at(-1)).toEqual({ type: 'resize', cols: 120, rows: 40 })
    socket.stop()
  })

  it('stops instead of reconnecting when the sandbox is closed', async () => {
    const { socket, statuses } = build()
    socket.start({ cols: 80, rows: 24 })
    await flush()
    FakeSocket.instances[0]!.open()
    FakeSocket.instances[0]!.drop(4409, 'scan sandbox is not running')

    expect(statuses).toContain('closed')
    expect(FakeSocket.instances).toHaveLength(1)
    socket.stop()
  })

  it('hands a closed sandbox to the saved-output fallback when there is one', async () => {
    const onUnavailable = vi.fn()
    const { socket, statuses } = build({ onUnavailable })
    socket.start({ cols: 80, rows: 24 })
    await flush()
    FakeSocket.instances[0]!.open()
    FakeSocket.instances[0]!.drop(4409, 'scan sandbox is not running')

    expect(onUnavailable).toHaveBeenCalledExactlyOnceWith('closed')
    expect(statuses).not.toContain('closed')
    expect(FakeSocket.instances).toHaveLength(1)
  })

  it('treats a 409 ticket (no node terminal here) as unavailable, not an error', async () => {
    const onUnavailable = vi.fn()
    const { socket, statuses } = build({
      onUnavailable,
      getTicket: async () => {
        throw new ApiError({
          status: 409,
          code: 'OCTO_EV_409_TERMINAL_BACKEND',
          message: 'Scans run in the node sandbox',
        })
      },
    })
    socket.start({ cols: 80, rows: 24 })
    await flush()
    expect(onUnavailable).toHaveBeenCalledExactlyOnceWith('unsupported')
    expect(statuses).not.toContain('error')
    expect(FakeSocket.instances).toHaveLength(0)
  })

  it('reports a ticket failure without opening a socket', async () => {
    const onStatus = vi.fn()
    const { socket } = build({
      getTicket: async () => {
        throw new Error('Scans run in the node sandbox')
      },
      onStatus,
    })
    socket.start({ cols: 80, rows: 24 })
    await flush()
    expect(onStatus).toHaveBeenCalledWith('error', 'Scans run in the node sandbox')
    expect(FakeSocket.instances).toHaveLength(0)
    socket.stop()
  })

  it('reconnects with a fresh ticket after a network drop', async () => {
    vi.useFakeTimers()
    const getTicket = vi.fn(async () => ticket)
    const { socket } = build({ getTicket, maxAttempts: 2 })
    socket.start({ cols: 80, rows: 24 })
    await vi.runOnlyPendingTimersAsync()
    expect(FakeSocket.instances).toHaveLength(1)
    FakeSocket.instances[0]!.open()
    FakeSocket.instances[0]!.receive(
      JSON.stringify({ type: 'connected', session_id: 'ws_scan', resumed: false }),
    )
    FakeSocket.instances[0]!.drop(1006, 'network')

    await vi.advanceTimersByTimeAsync(2000)
    expect(getTicket).toHaveBeenCalledTimes(2)
    expect(FakeSocket.instances).toHaveLength(2)
    expect(FakeSocket.instances[1]!.url).toContain('session=')
    socket.stop()
    vi.useRealTimers()
  })
})

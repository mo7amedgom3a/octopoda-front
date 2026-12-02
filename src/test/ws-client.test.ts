import { ArchitectureSocket, type RealtimeEvent, SeenIds } from '@/shared/api/ws-client'

class FakeSocket {
  static instances: FakeSocket[] = []
  readonly OPEN = 1
  readyState = 1
  url: string
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((m: { data: string }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  constructor(url: string) {
    this.url = url
    FakeSocket.instances.push(this)
  }
  send(data: string) {
    this.sent.push(data)
  }
  close() {}
  receive(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) })
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))
const event = (id: string, type = 'graph.patched'): RealtimeEvent => ({
  id,
  type,
  ts: '2026-12-01T00:00:00Z',
  architectureId: 'arc_1',
  revision: 1,
  payload: {},
})

describe('SeenIds', () => {
  it('dedupes and forgets the oldest past its limit', () => {
    const seen = new SeenIds(2)
    expect(seen.add('a')).toBe(true)
    expect(seen.add('a')).toBe(false)
    seen.add('b')
    seen.add('c')
    expect(seen.add('a')).toBe(true)
  })
})

describe('ArchitectureSocket', () => {
  beforeEach(() => {
    FakeSocket.instances = []
  })

  it('delivers each event once and resyncs after a reconnect', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
    const onEvent = vi.fn()
    const onResync = vi.fn()
    const socket = new ArchitectureSocket('arc_1', {
      onEvent,
      onResync,
      getTicket: async () => 'tkt',
      WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
    })
    socket.start()
    await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(1))
    const first = FakeSocket.instances[0]!
    expect(first.url).toContain('/v1/ws?ticket=tkt')

    first.receive({ type: 'hello', architectures: ['arc_1'] })
    first.receive(event('evt_1'))
    first.receive(event('evt_1'))
    first.receive({ type: 'pong' })
    expect(onEvent).toHaveBeenCalledTimes(1)
    expect(onResync).not.toHaveBeenCalled()

    first.onclose?.({ code: 1006 })
    await vi.advanceTimersByTimeAsync(1_000)
    vi.useRealTimers()
    await flush()
    await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(2))
    FakeSocket.instances[1]!.receive({ type: 'hello', architectures: ['arc_1'] })
    expect(onResync).toHaveBeenCalledTimes(1)
    socket.stop()
  })
})

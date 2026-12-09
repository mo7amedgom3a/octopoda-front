import '@testing-library/jest-dom/vitest'

import { configureApiClient } from '@/shared/api/client'
import { useSession } from '@/stores/session.store'

import { server } from './msw'

// Radix (Select, Popover) observes sizes; jsdom has no layout engine, so a no-op is enough.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

// Radix Select opens with pointer-capture APIs jsdom does not implement.
Object.assign(Element.prototype, {
  hasPointerCapture: () => false,
  releasePointerCapture: () => undefined,
  scrollIntoView: () => undefined,
})

configureApiClient({ getToken: () => useSession.getState().token, onUnauthenticated: () => {} })

beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

import '@testing-library/jest-dom/vitest'

import { configureApiClient } from '@/shared/api/client'
import { useSession } from '@/stores/session.store'

import { server } from './msw'

configureApiClient({ getToken: () => useSession.getState().token, onUnauthenticated: () => {} })

beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

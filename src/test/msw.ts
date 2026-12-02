import { setupServer } from 'msw/node'

/** Shared MSW server for Vitest. Add handlers per test with `server.use(...)`. */
export const server = setupServer()

import { z } from 'zod'

const EnvSchema = z.object({
  VITE_API_URL: z.url().default('http://localhost:8000'),
  VITE_WS_URL: z.string().default('ws://localhost:8000'),
})

/** Validated environment. Fails fast at startup on a bad value. */
export const env = EnvSchema.parse(import.meta.env)

/**
 * Where the browser sends API and WebSocket traffic. In dev it's the app's own origin (the Vite
 * proxy forwards `/v1` and `/health` to VITE_API_URL); in a build it's VITE_API_URL / VITE_WS_URL.
 */
export const apiBase = import.meta.env.DEV ? window.location.origin : env.VITE_API_URL
export const wsBase = import.meta.env.DEV
  ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`
  : env.VITE_WS_URL

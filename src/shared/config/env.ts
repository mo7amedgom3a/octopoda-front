import { z } from 'zod'

const EnvSchema = z.object({
  VITE_API_URL: z.url().default('http://localhost:8000'),
  VITE_WS_URL: z.string().default('ws://localhost:8000'),
})

/** Validated environment. Fails fast at startup on a bad value. */
export const env = EnvSchema.parse(import.meta.env)

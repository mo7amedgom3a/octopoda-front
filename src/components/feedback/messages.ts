import { isApiError } from '@/shared/api/errors'

/** A one-line hint from the error's `details.fix` (when the backend sends one). */
export function fixHint(error: unknown): string | undefined {
  if (!isApiError(error)) return undefined
  const fix = error.fix
  if (!fix) return error.retryable ? 'This is temporary. Try again in a moment.' : undefined
  if (typeof fix.hint === 'string') return fix.hint
  if (typeof fix.message === 'string') return fix.message
  return undefined
}

export function errorMessage(error: unknown): string {
  if (isApiError(error)) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}

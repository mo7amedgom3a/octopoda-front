import { useCallback, useRef } from 'react'

/** Header the backend reads for work-starting writes (backlog §2). */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key'

export function newIntentKey(): string {
  return crypto.randomUUID()
}

/**
 * One key per user intent: the same key is reused on retry of the same intent, and a new one is
 * made after `reset()` (call it on success, or when the user changes the input).
 */
export function useIntentKey() {
  const ref = useRef<string | null>(null)
  const get = useCallback(() => (ref.current ??= newIntentKey()), [])
  const reset = useCallback(() => {
    ref.current = null
  }, [])
  return { get, reset, headers: () => ({ [IDEMPOTENCY_HEADER]: get() }) }
}

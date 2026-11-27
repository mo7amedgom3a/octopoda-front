import type { z } from 'zod'

import { env } from '@/shared/config/env'

/** Stable backend error envelope: {"error": {code, message, paths, retryable}}. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly paths: string[]
  readonly retryable: boolean

  constructor(
    status: number,
    code: string,
    message: string,
    paths: string[] = [],
    retryable = false,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.paths = paths
    this.retryable = retryable
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown; idempotencyKey?: string }

/**
 * Low-level HTTP client for the API layer. Feature `api/` modules call this (or the
 * generated SDK in `./generated`) and validate responses with Zod.
 */
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  { body, idempotencyKey, headers, ...init }: RequestOptions = {},
): Promise<T> {
  const response = await fetch(new URL(path, env.VITE_API_URL), {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(idempotencyKey && { 'X-Octopoda-Idempotency-Key': idempotencyKey }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const payload: unknown =
    response.status === 204 ? undefined : await response.json().catch(() => undefined)

  if (!response.ok) {
    const error = (payload as { error?: Partial<ApiError> } | undefined)?.error
    throw new ApiError(
      response.status,
      error?.code ?? 'OCTO_HTTP_ERROR',
      error?.message ?? response.statusText,
      error?.paths,
      error?.retryable,
    )
  }
  return schema.parse(payload)
}

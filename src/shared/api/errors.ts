/**
 * The one API error type. Built from the backend envelope
 * `{"error": {code, message, paths, retryable, details, requestId}}` (backend app/core/errors.py).
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly paths: string[]
  readonly retryable: boolean
  readonly details: Record<string, unknown>
  readonly requestId: string | undefined

  constructor(init: {
    status: number
    code: string
    message: string
    paths?: string[]
    retryable?: boolean
    details?: Record<string, unknown>
    requestId?: string
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.paths = init.paths ?? []
    this.retryable = init.retryable ?? false
    this.details = init.details ?? {}
    this.requestId = init.requestId
  }

  /** `404` also means "not yours" (backlog §2): never show "forbidden" for it. */
  get isNotFound() {
    return this.status === 404
  }
  get isForbidden() {
    return this.status === 403
  }
  get isConflict() {
    return this.status === 409
  }
  get isUnauthenticated() {
    return this.status === 401
  }

  /** The response body when the endpoint answered 4xx with its normal shape instead of the envelope. */
  body<T>(): T | undefined {
    return this.details.body as T | undefined
  }

  /** Fix hints the backend attaches to an error (`details.fix`), e.g. intent choices or targets. */
  get fix(): Record<string, unknown> | undefined {
    const fix = this.details.fix
    return fix && typeof fix === 'object' ? (fix as Record<string, unknown>) : undefined
  }
}

interface Envelope {
  error?: {
    code?: string
    message?: string
    paths?: string[]
    retryable?: boolean
    details?: Record<string, unknown>
    requestId?: string
  }
}

/** Turn whatever the fetch layer threw (envelope, text, network error) into an ApiError. */
export function toApiError(raw: unknown, response: Response | undefined): ApiError {
  if (raw instanceof ApiError) return raw
  const status = response?.status ?? 0
  const env = (raw && typeof raw === 'object' ? (raw as Envelope).error : undefined) ?? undefined
  if (env) {
    return new ApiError({
      status,
      code: env.code ?? 'OCTO_HTTP_ERROR',
      message: env.message ?? response?.statusText ?? 'Request failed',
      paths: env.paths,
      retryable: env.retryable,
      details: env.details,
      requestId: env.requestId,
    })
  }
  if (raw && typeof raw === 'object' && response) {
    // Some endpoints (e.g. `ui/actions`) answer 4xx with their normal body ({errorCode, message,
    // issues…}) instead of the envelope. Keep that body so callers can read it.
    const body = raw as { errorCode?: string | null; message?: string | null }
    return new ApiError({
      status,
      code: body.errorCode ?? 'OCTO_HTTP_ERROR',
      message: body.message ?? response.statusText ?? 'Request failed',
      details: { body: raw },
    })
  }
  if (!response) {
    return new ApiError({
      status: 0,
      code: 'OCTO_NETWORK',
      message: 'Cannot reach the Octopoda API. Check your connection and try again.',
      retryable: true,
    })
  }
  return new ApiError({
    status,
    code: 'OCTO_HTTP_ERROR',
    message: typeof raw === 'string' && raw ? raw : response.statusText || 'Request failed',
  })
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

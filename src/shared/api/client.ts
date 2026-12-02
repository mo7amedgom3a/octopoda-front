import { apiBase } from '@/shared/config/env'

import { toApiError } from './errors'
import { installEtagCache } from './etag'
import { client } from './generated/client.gen'

let tokenGetter: () => string | null = () => null
let onUnauthenticated: () => void = () => {}

/**
 * Configure the generated client once at startup: base URL, bearer auth, and the single
 * ApiError for every failed call. All SDK calls throw (`throwOnError`) so TanStack Query sees errors.
 */
export function configureApiClient(opts: {
  getToken: () => string | null
  onUnauthenticated: () => void
}) {
  tokenGetter = opts.getToken
  onUnauthenticated = opts.onUnauthenticated
  client.setConfig({
    baseUrl: apiBase,
    throwOnError: true,
    auth: () => tokenGetter() ?? undefined,
    headers: { 'X-Octopoda-Client': 'octopoda-web' },
  })
}

client.interceptors.error.use((error, response) => {
  const apiError = toApiError(error, response)
  if (apiError.isUnauthenticated && tokenGetter()) onUnauthenticated()
  return apiError
})

installEtagCache(client)

export { client }

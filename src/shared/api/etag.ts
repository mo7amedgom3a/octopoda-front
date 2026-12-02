/**
 * Conditional GETs for `…/dsl` and `…/view` (backlog §2). Remembers the last body per URL with its
 * ETag, sends `If-None-Match`, and turns a `304` back into a `200` with the cached body, so callers
 * never see the difference.
 *
 * Cross-origin, the browser only exposes `ETag` if the API lists it in
 * `Access-Control-Expose-Headers`; without that this is a no-op (always a full 200).
 */
import type { Client } from './generated/client'

const ETAG_PATH = /\/v1\/architectures\/[^/]+\/(dsl|view)(\?|$)/
const MAX_ENTRIES = 50

interface Entry {
  etag: string
  body: string
  contentType: string
}

const cache = new Map<string, Entry>()

function remember(url: string, entry: Entry) {
  cache.delete(url)
  cache.set(url, entry)
  if (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
}

export function installEtagCache(client: Client) {
  client.interceptors.request.use((request) => {
    if (request.method !== 'GET' || !ETAG_PATH.test(request.url)) return request
    const hit = cache.get(request.url)
    if (hit) request.headers.set('If-None-Match', hit.etag)
    return request
  })

  client.interceptors.response.use(async (response, request) => {
    if (request.method !== 'GET' || !ETAG_PATH.test(request.url)) return response
    if (response.status === 304) {
      const hit = cache.get(request.url)
      if (hit) {
        return new Response(hit.body, { status: 200, headers: { 'Content-Type': hit.contentType } })
      }
      return response
    }
    const etag = response.headers.get('ETag')
    if (response.ok && etag) {
      const body = await response.clone().text()
      remember(request.url, {
        etag,
        body,
        contentType: response.headers.get('Content-Type') ?? 'application/json',
      })
    }
    return response
  })
}

/** For tests and sign-out. */
export function clearEtagCache() {
  cache.clear()
}

import { http, HttpResponse } from 'msw'

import { ApiError, toApiError } from '@/shared/api/errors'
import { can, MIN_ROLE } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { useSession } from '@/stores/session.store'

import { server } from './msw'

describe('toApiError', () => {
  it('reads the backend envelope', () => {
    const err = toApiError(
      {
        error: {
          code: 'OCTO_WH_409_CONFLICT',
          message: 'The graph moved',
          retryable: false,
          details: { fix: { hint: 'Refresh and re-apply' } },
          requestId: 'req_1',
        },
      },
      new Response(null, { status: 409 }),
    )
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(409)
    expect(err.isConflict).toBe(true)
    expect(err.code).toBe('OCTO_WH_409_CONFLICT')
    expect(err.fix).toEqual({ hint: 'Refresh and re-apply' })
    expect(err.requestId).toBe('req_1')
  })

  it('treats a missing response as a retryable network error', () => {
    const err = toApiError(new TypeError('Failed to fetch'), undefined)
    expect(err.code).toBe('OCTO_NETWORK')
    expect(err.retryable).toBe(true)
  })
})

describe('permissions', () => {
  it('follows the backlog §6 matrix', () => {
    expect(can('viewer', 'read')).toBe(true)
    expect(can('viewer', 'edit')).toBe(false)
    expect(can('engineer', 'decide')).toBe(true)
    expect(can('engineer', 'tokens')).toBe(false)
    expect(can('owner', 'tokens')).toBe(true)
    expect(can(null, 'read')).toBe(false)
    expect(MIN_ROLE.edit).toBe('engineer')
    expect(MIN_ROLE['bind-repo']).toBe('admin')
  })
})

describe('cn', () => {
  it('keeps a custom font size next to a text color', () => {
    expect(cn('text-2xs', 'text-ink-3')).toBe('text-2xs text-ink-3')
    expect(cn('text-sm', 'text-md')).toBe('text-md')
  })
})

describe('session', () => {
  it('signs in with a dev token, then loads /me with the bearer token', async () => {
    let auth: string | null = null
    server.use(
      http.post('*/v1/auth/dev-token', () =>
        HttpResponse.json({
          accessToken: 'tok_1',
          expiresAt: '2030-01-01T00:00:00Z',
          actor: { type: 'user', id: 'usr_1' },
          organization: {
            id: 'org_1',
            slug: 'acme',
            name: 'Acme',
            plan: 'free',
            homeRegion: 'me-central-1',
          },
          role: 'owner',
          scopes: [],
        }),
      ),
      http.get('*/v1/me', ({ request }) => {
        auth = request.headers.get('Authorization')
        return HttpResponse.json({
          actor: { type: 'user', id: 'usr_1' },
          memberships: [
            {
              organization: {
                id: 'org_1',
                slug: 'acme',
                name: 'Acme',
                plan: 'free',
                homeRegion: 'me-central-1',
              },
              role: 'owner',
            },
          ],
          scopes: [],
        })
      }),
    )
    await useSession.getState().signIn('dev@octopoda.local', 'acme')
    const s = useSession.getState()
    expect(s.token).toBe('tok_1')
    expect(s.role).toBe('owner')
    expect(s.me?.memberships).toHaveLength(1)
    expect(auth).toBe('Bearer tok_1')
    s.signOut()
  })
})

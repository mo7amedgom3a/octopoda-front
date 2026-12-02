import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { MeOut, OrganizationOut, Role } from '@/shared/api/generated/types.gen'
import { devTokenV1AuthDevTokenPost, meV1MeGet, unwrap } from '@/shared/api/sdk'

interface SessionState {
  token: string | null
  email: string | null
  /** The org the current token was issued for. */
  org: OrganizationOut | null
  role: Role | null
  scopes: string[]
  /** Last `GET /v1/me` (actor, memberships, scopes). */
  me: MeOut | null
  signIn: (email: string, orgSlug: string) => Promise<void>
  /** Re-issue a dev token for another org the person belongs to. */
  switchOrg: (orgSlug: string) => Promise<void>
  refreshMe: () => Promise<MeOut | null>
  signOut: () => void
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      token: null,
      email: null,
      org: null,
      role: null,
      scopes: [],
      me: null,
      signIn: async (email, orgSlug) => {
        const issued = await unwrap(
          devTokenV1AuthDevTokenPost({ body: { email, orgSlug }, throwOnError: true }),
        )
        set({
          token: issued.accessToken,
          email,
          org: issued.organization,
          role: issued.role,
          scopes: issued.scopes,
        })
        await get().refreshMe()
      },
      switchOrg: async (orgSlug) => {
        const email = get().email
        if (!email) throw new Error('Sign in first')
        await get().signIn(email, orgSlug)
      },
      refreshMe: async () => {
        if (!get().token) return null
        const me = await unwrap(meV1MeGet({ throwOnError: true }))
        set({ me, scopes: me.scopes })
        return me
      },
      signOut: () => set({ token: null, email: null, org: null, role: null, scopes: [], me: null }),
    }),
    {
      name: 'octopoda-session',
      version: 2,
      // v1 stored {orgSlug, orgName}; drop it and ask to sign in again.
      migrate: () => ({ token: null, email: null, org: null, role: null, scopes: [], me: null }),
      partialize: ({ token, email, org, role, scopes }) => ({ token, email, org, role, scopes }),
    },
  ),
)

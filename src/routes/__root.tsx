import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'

import { AppShell } from '@/components/layout'
import { OrgSwitcher, SignInScreen, UserMenu } from '@/features/workspace'
import { useSession } from '@/stores/session.store'

export interface RouterContext {
  queryClient: QueryClient
}

/** Routes that render without a session (dev-only design reference). */
const PUBLIC = ['/design']

function Root() {
  const token = useSession((s) => s.token)
  const me = useSession((s) => s.me)
  const refreshMe = useSession((s) => s.refreshMe)
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  useEffect(() => {
    if (token && !me) void refreshMe().catch(() => {})
  }, [token, me, refreshMe])

  if (PUBLIC.includes(pathname)) return <Outlet />
  if (!token) return <SignInScreen />
  return (
    <AppShell nav={<OrgSwitcher />} actions={<UserMenu />}>
      <Outlet />
    </AppShell>
  )
}

export const Route = createRootRouteWithContext<RouterContext>()({ component: Root })

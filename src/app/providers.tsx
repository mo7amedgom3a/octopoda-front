import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { configureApiClient } from '@/shared/api/client'
import { clearEtagCache } from '@/shared/api/etag'
import { queryClient } from '@/shared/api/query-client'
import { Toaster } from '@/shared/ui/sonner'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { useSession } from '@/stores/session.store'

configureApiClient({
  getToken: () => useSession.getState().token,
  onUnauthenticated: () => {
    useSession.getState().signOut()
    clearEtagCache()
    queryClient.clear()
  },
})

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        {children}
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

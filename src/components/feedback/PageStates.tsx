import type { ReactNode } from 'react'

import { isApiError } from '@/shared/api/errors'
import { Skeleton } from '@/shared/ui/skeleton'

import { ErrorState, ForbiddenState } from './ErrorState'

/**
 * The four states every page defines (backlog §2): loading, empty, error, forbidden.
 * Pass a TanStack query (or anything shaped like one) and render the data in `children`.
 */
export function PageStates<T>({
  query,
  isEmpty,
  empty,
  loading,
  what,
  children,
}: {
  query: { data: T | undefined; isPending: boolean; error: unknown; refetch: () => unknown }
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  loading?: ReactNode
  /** Used in the forbidden message ("You don't have access to <what>"). */
  what?: string
  children: (data: T) => ReactNode
}) {
  if (query.error) {
    if (isApiError(query.error) && query.error.isForbidden) return <ForbiddenState what={what} />
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  }
  if (query.isPending || query.data === undefined) return <>{loading ?? <ListSkeleton />}</>
  if (isEmpty?.(query.data) && empty) return <>{empty}</>
  return <>{children(query.data)}</>
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full rounded-lg" />
      ))}
    </div>
  )
}

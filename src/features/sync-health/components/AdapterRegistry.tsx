import { useQuery } from '@tanstack/react-query'

import { ErrorState, ListSkeleton } from '@/components/feedback'
import { Badge } from '@/shared/ui/badge'

import { adaptersQuery } from '../api/queries'

/** Every adapter the platform ships, what it reads or writes, and whether it is on. */
export function AdapterRegistry() {
  const adapters = useQuery(adaptersQuery())
  if (adapters.isPending) return <ListSkeleton rows={3} />
  if (adapters.error)
    return <ErrorState error={adapters.error} onRetry={() => void adapters.refetch()} />
  return (
    <ul className="bg-surface divide-y rounded-lg border" data-testid="adapter-registry">
      {adapters.data.map((adapter) => (
        <li key={adapter.component} className="space-y-1 px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{adapter.displayName}</span>
            <span className="text-ink-4 font-mono text-xs">{adapter.component}</span>
            {!adapter.enabled && <Badge variant="outline">disabled</Badge>}
            <span className="text-ink-3 ml-auto text-xs">
              {adapter.direction} · {adapter.writeMode}
              {adapter.authority && <> · {adapter.authority} authority</>}
              {adapter.expectedIntervalSeconds && (
                <> · every {formatInterval(adapter.expectedIntervalSeconds)}</>
              )}
            </span>
          </div>
          {adapter.description && <p className="text-ink-3 text-xs">{adapter.description}</p>}
          {(adapter.triggers.length > 0 || adapter.capabilities.length > 0) && (
            <div className="flex flex-wrap gap-1">
              {adapter.triggers.map((trigger) => (
                <Badge key={`t-${trigger}`} variant="secondary" className="text-2xs">
                  {trigger}
                </Badge>
              ))}
              {adapter.capabilities.map((capability) => (
                <Badge key={`c-${capability}`} variant="outline" className="text-2xs">
                  {capability}
                </Badge>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function formatInterval(seconds: number) {
  if (seconds % 86_400 === 0) return `${seconds / 86_400} d`
  if (seconds % 3_600 === 0) return `${seconds / 3_600} h`
  if (seconds % 60 === 0) return `${seconds / 60} min`
  return `${seconds} s`
}

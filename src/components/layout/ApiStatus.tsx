import { useQuery } from '@tanstack/react-query'

import { healthQuery } from '@/shared/api/health'
import { cn } from '@/shared/lib/utils'

export function ApiStatus() {
  const { data, isPending, isError } = useQuery(healthQuery)
  const label = isPending ? 'Checking API…' : isError ? 'API offline' : `API ${data.status}`

  return (
    <span className="text-muted-foreground flex items-center gap-2 text-xs" role="status">
      <span
        className={cn(
          'size-2 rounded-full',
          isPending && 'bg-amber-400',
          isError && 'bg-red-500',
          data && 'bg-emerald-500',
        )}
      />
      {label}
    </span>
  )
}

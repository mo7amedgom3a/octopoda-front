import { useQuery } from '@tanstack/react-query'

import { healthQuery } from '@/shared/api/health'
import { cn } from '@/shared/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

/** Quiet dot in the header; the word only shows when something is wrong. */
export function ApiStatus() {
  const { data, isPending, isError } = useQuery(healthQuery)
  const label = isPending ? 'Checking API…' : isError ? 'API offline' : `API ${data.status}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="text-ink-3 flex items-center gap-1.5 text-xs"
          role="status"
          aria-label={label}
        >
          <span
            className={cn(
              'size-2 rounded-full',
              isPending && 'bg-sync-degraded',
              isError && 'bg-sync-error',
              data && 'bg-sync-healthy',
            )}
          />
          {isError && 'API offline'}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

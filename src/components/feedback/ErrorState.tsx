import { CircleAlert, Lock } from 'lucide-react'

import { isApiError } from '@/shared/api/errors'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { errorMessage, fixHint } from './messages'

/** Message + fix hint + retry. Never a bare error code (README §2.6). */
export function ErrorState({
  error,
  onRetry,
  compact,
  className,
}: {
  error: unknown
  onRetry?: () => void
  compact?: boolean
  className?: string
}) {
  const hint = fixHint(error)
  const requestId = isApiError(error) ? error.requestId : undefined
  return (
    <div
      role="alert"
      className={cn(
        'flex gap-3 text-left',
        compact
          ? 'bg-surface items-start rounded-lg border p-3'
          : 'mx-auto max-w-md flex-col items-center px-6 py-16 text-center',
        className,
      )}
    >
      <CircleAlert
        className={cn('text-diff-removed shrink-0', compact ? 'mt-0.5 size-4' : 'size-6')}
        aria-hidden
      />
      <div className={cn('space-y-1', compact ? 'min-w-0 flex-1' : '')}>
        <p className={cn('text-ink', compact ? 'text-sm' : 'text-md font-medium')}>
          {errorMessage(error)}
        </p>
        {hint && <p className="text-ink-3 text-sm">{hint}</p>}
        {requestId && !compact && (
          <p className="text-2xs text-ink-4 font-mono">Request {requestId}</p>
        )}
      </div>
      {onRetry && (
        <Button variant="outline" size={compact ? 'xs' : 'sm'} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function ForbiddenState({ what = 'this' }: { what?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center">
      <Lock className="text-ink-3 size-6" aria-hidden />
      <p className="text-md font-medium">You don't have access to {what}.</p>
      <p className="text-ink-3 text-base">Ask an admin of this organization for access.</p>
    </div>
  )
}

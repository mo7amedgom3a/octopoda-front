import { useQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { useState } from 'react'

import { RelativeTime } from '@/components/data'
import { errorMessage } from '@/components/feedback'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Skeleton } from '@/shared/ui/skeleton'

import { agentSessionsQuery } from '../api/queries'

/** Only what needs saying: a chat that waits for an answer, or one that stopped. */
const STATUS: Record<string, string> = {
  waiting: 'Waiting for you',
  error: 'Stopped with an error',
  closed: 'Closed',
}

/** The chats of this architecture, newest first. Everyone in the project sees the same list. */
export function SessionList({
  arcId,
  active,
  onOpen,
}: {
  arcId: string
  active?: string
  onOpen: (sessionId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const sessions = useQuery({ ...agentSessionsQuery(arcId), enabled: open })
  const rows = sessions.data?.data ?? []
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label="Earlier chats" title="Earlier chats">
          <History className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-1">
        {sessions.isPending ? (
          <div className="space-y-2 p-2" aria-busy="true" aria-label="Loading the chats">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : sessions.error ? (
          <p role="alert" className="text-diff-removed-fg p-2 text-xs">
            {errorMessage(sessions.error)}
          </p>
        ) : rows.length === 0 ? (
          <p className="text-ink-3 p-2 text-xs">No chats yet.</p>
        ) : (
          <ul aria-label="Earlier chats" className="max-h-80 overflow-y-auto">
            {rows.map((session) => (
              <li key={session.id}>
                <button
                  type="button"
                  aria-current={session.id === active || undefined}
                  onClick={() => {
                    setOpen(false)
                    onOpen(session.id)
                  }}
                  className={cn(
                    'hover:bg-muted focus-visible:bg-muted w-full rounded-sm px-2 py-1.5 text-left outline-hidden',
                    session.id === active && 'bg-muted',
                  )}
                >
                  <span className="block truncate text-sm">{session.title || 'Untitled chat'}</span>
                  <span className="text-ink-3 text-2xs flex gap-1.5">
                    <RelativeTime value={session.createdAt} />
                    {STATUS[session.status] && (
                      <>
                        <span aria-hidden>·</span>
                        {STATUS[session.status]}
                      </>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}

import { TriangleAlert } from 'lucide-react'

import { Button } from '@/shared/ui/button'

/** "Someone changed this" → Keep mine / Take theirs (README §3). */
export function ConflictBanner({
  message = 'Someone changed this while you were editing.',
  paths = [],
  onKeepMine,
  onTakeTheirs,
  busy,
}: {
  message?: string
  paths?: string[]
  onKeepMine: () => void
  onTakeTheirs: () => void
  busy?: boolean
}) {
  return (
    <div
      role="alert"
      className="border-diff-changed/40 bg-diff-changed-bg flex items-start gap-3 rounded-lg border px-3 py-2 text-sm"
    >
      <TriangleAlert className="text-diff-changed mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="text-diff-changed-fg min-w-0 flex-1">
        <p className="font-medium">{message}</p>
        {paths.length > 0 && <p className="text-2xs truncate font-mono">{paths.join(', ')}</p>}
      </div>
      <div className="flex shrink-0 gap-1.5">
        <Button size="xs" variant="outline" onClick={onTakeTheirs} disabled={busy}>
          Take theirs
        </Button>
        <Button size="xs" onClick={onKeepMine} disabled={busy}>
          Keep mine
        </Button>
      </div>
    </div>
  )
}

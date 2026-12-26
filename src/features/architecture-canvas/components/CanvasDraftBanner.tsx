import { Loader2, RefreshCw, X } from 'lucide-react'

import { draftCounts } from '@/canvas/drawing/preview'
import type { CanvasDraftOut } from '@/shared/api/sdk'
import { Button } from '@/shared/ui/button'

/** What a canvas draft would add and change, with Apply / Discard. The canvas behind it shows it. */
export function CanvasDraftBanner({
  draft,
  busy,
  editable,
  onApply,
  onDiscard,
  onRefresh,
  onClose,
}: {
  draft: CanvasDraftOut
  busy: boolean
  /** Viewers look; engineers apply. */
  editable: boolean
  onApply: () => void
  onDiscard: () => void
  onRefresh: () => void
  onClose: () => void
}) {
  const { added, changed, removed, components } = draft.changes
  const open = draft.status === 'draft'
  return (
    <div
      role="region"
      aria-label="Canvas preview"
      data-testid="canvas-draft-banner"
      data-draft-banner
      className="bg-surface/95 pointer-events-auto absolute inset-x-3 top-3 z-30 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2 shadow-md backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          Canvas preview
          {!open && <span className="text-ink-3 font-normal"> · {draft.status}</span>}
        </p>
        <p className="text-ink-3 tabular text-xs">
          {draftCounts({
            added: added.length,
            changed: changed.length,
            removed: removed.length,
            components: components.length,
          })}
          . The architecture does not change.
        </p>
        {open && draft.stale && (
          <p className="text-diff-removed-fg text-xs" role="alert">
            The page changed since this was prepared. Update the preview and look again.
          </p>
        )}
      </div>
      {open && editable ? (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={onDiscard} disabled={busy}>
            Discard
          </Button>
          {draft.stale ? (
            <Button size="sm" onClick={onRefresh} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw />}
              Update preview
            </Button>
          ) : (
            <Button size="sm" onClick={onApply} disabled={busy} data-testid="apply-canvas-draft">
              {busy && <Loader2 className="size-4 animate-spin" />}
              Apply
            </Button>
          )}
        </div>
      ) : (
        <Button size="icon-sm" variant="ghost" aria-label="Close" onClick={onClose}>
          <X className="size-4" />
        </Button>
      )}
    </div>
  )
}

import { ChevronDown, Columns3, LayoutGrid, Loader2, Sparkles, Wand2, X } from 'lucide-react'

import { type FrameId, FRAMES, frameLabel } from '@/canvas/layout/frames'
import type { DraftOut, DraftSummaryOut } from '@/shared/api/sdk'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

/**
 * Tidy up (ELK, saved at once) next to Organize: the diagram engine plans zones, the main path and a
 * board for the chosen frame, as a draft to preview. "Compare options" plans every arrangement that
 * suits the page and recommends one; "with AI" asks the agent to design it.
 */
export function OrganizeMenu({
  frame,
  onFrame,
  onTidy,
  onOrganize,
  onCompare,
  onOrganizeWithAi,
  busy,
  disabled,
}: {
  frame: FrameId
  onFrame: (frame: FrameId) => void
  onTidy: () => void
  onOrganize: () => void
  onCompare: () => void
  onOrganizeWithAi: () => void
  busy: boolean
  disabled: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled} aria-label="Organize the layout">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <LayoutGrid className="size-4" />}
          Organize
          <ChevronDown className="text-ink-3 size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onSelect={onOrganize}>
          <Wand2 className="size-4" />
          <div>
            <p>Organize</p>
            <p className="text-ink-3 text-2xs">Zones, flow left to right; preview first</p>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onCompare}>
          <Columns3 className="size-4" />
          <div>
            <p>Compare options</p>
            <p className="text-ink-3 text-2xs">Up to three arrangements, one recommended</p>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onOrganizeWithAi}>
          <Sparkles className="size-4" />
          <div>
            <p>Organize with AI</p>
            <p className="text-ink-3 text-2xs">The agent designs it; preview first</p>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onTidy}>
          <LayoutGrid className="size-4" />
          <div>
            <p>Tidy up</p>
            <p className="text-ink-3 text-2xs">Pack every level now (no preview)</p>
          </div>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-ink-3 text-2xs">Board size</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={frame} onValueChange={(value) => onFrame(value as FrameId)}>
          {FRAMES.map((item) => (
            <DropdownMenuRadioItem
              key={item.id}
              value={item.id}
              onSelect={(e) => e.preventDefault()}
            >
              {item.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** What a draft would do, with Apply / Discard. The canvas behind it shows the draft. */
export function DraftBanner({
  draft,
  options = [],
  busy,
  onPick,
  onApply,
  onDiscard,
  onClose,
}: {
  draft: DraftOut
  /** The arrangements planned together with this one (itself included), best first. */
  options?: DraftSummaryOut[]
  busy: boolean
  onPick?: (draftId: string) => void
  onApply: () => void
  onDiscard: () => void
  onClose: () => void
}) {
  const { metrics, board, steps } = draft.plan
  const diff = draft.diff
  const open = draft.status === 'draft'
  return (
    <div
      role="region"
      aria-label="Layout draft"
      data-testid="layout-draft-banner"
      data-draft-banner
      className="bg-surface/95 pointer-events-auto absolute inset-x-3 top-3 z-30 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2 shadow-md backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {draft.option?.title ?? 'Layout draft'}
          {draft.status !== 'draft' && (
            <span className="text-ink-3 font-normal"> · {draft.status}</span>
          )}
        </p>
        <p className="text-ink-3 tabular text-xs">
          {frameLabel(board.frame)} · {Math.round(board.width)} × {Math.round(board.height)} ·{' '}
          {metrics.crossings} crossing{metrics.crossings === 1 ? '' : 's'} · {metrics.overlaps}{' '}
          overlap
          {metrics.overlaps === 1 ? '' : 's'}
          {(metrics.covered ?? 0) > 0 && (
            <>
              {' '}
              · {metrics.covered} line{metrics.covered === 1 ? '' : 's'} over something
            </>
          )}
          {metrics.readableZoom != null && (
            <> · readable at {Math.round(metrics.readableZoom * 100)}%</>
          )}
          {' · '}
          {diff.moved} move{diff.moved === 1 ? 's' : ''}
          {diff.hiddenAdded > 0 && <>, {diff.hiddenAdded} hidden</>}
          {diff.collapsed > 0 && <>, {diff.collapsed} collapsed</>}
          {steps.length > 0 && <> · fitted by {steps.join(', ')}</>}
        </p>
        {draft.option && <p className="text-ink-2 text-xs">{draft.option.reason}</p>}
        {draft.stale && (
          <p className="text-diff-removed-fg text-xs" role="alert">
            The diagram or its layout changed since this was planned. Organize again.
          </p>
        )}
      </div>
      {open && options.length > 1 && (
        <div role="group" aria-label="Arrangements" className="flex flex-wrap items-center gap-1">
          {options.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={item.id === draft.id ? 'secondary' : 'ghost'}
              aria-pressed={item.id === draft.id}
              disabled={busy}
              onClick={() => onPick?.(item.id)}
            >
              {item.option?.title}
              {item.option?.recommended && (
                <span className="text-ink-3 text-2xs font-normal">Recommended</span>
              )}
            </Button>
          ))}
        </div>
      )}
      {open ? (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={onDiscard} disabled={busy}>
            Discard
          </Button>
          <Button
            size="sm"
            onClick={onApply}
            disabled={busy || draft.stale}
            data-testid="apply-layout-draft"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            Apply layout
          </Button>
        </div>
      ) : (
        <Button size="icon-sm" variant="ghost" aria-label="Close" onClick={onClose}>
          <X className="size-4" />
        </Button>
      )}
    </div>
  )
}

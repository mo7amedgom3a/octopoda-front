import { Box, Image, LayoutGrid, PenLine, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { oneColour } from '@/canvas/drawing/tones'
import { cn } from '@/shared/lib/utils'
import type { Mention, MentionType } from '@/shared/lib/mentions'

const GLYPH = { component: Box, item: PenLine, icon: Image, page: LayoutGrid } satisfies Record<
  MentionType,
  typeof Box
>

export function MentionGlyph({ mention }: { mention: Pick<Mention, 'type' | 'id' | 'iconUrl'> }) {
  const Glyph = GLYPH[mention.type] ?? Box
  return mention.iconUrl ? (
    <img
      src={mention.iconUrl}
      alt=""
      className={cn('size-3.5 shrink-0', oneColour(mention.id, mention.iconUrl) && 'dark:invert')}
      draggable={false}
    />
  ) : (
    <Glyph className="text-ink-3 size-3.5 shrink-0" aria-hidden />
  )
}

/** One thing the message is about. Removable while writing, clickable once sent. */
export function MentionChip({
  mention,
  onRemove,
  onOpen,
  children,
}: {
  mention: Mention
  onRemove?: () => void
  onOpen?: () => void
  children?: ReactNode
}) {
  const label = (
    <>
      <MentionGlyph mention={mention} />
      <span className="truncate">{children ?? mention.name}</span>
    </>
  )
  const shape =
    'bg-muted text-ink-2 text-2xs inline-flex h-5 max-w-44 items-center gap-1 rounded-full px-2'
  if (onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={cn(shape, 'hover:bg-sunken focus-visible:ring-ring/50 focus-visible:ring-2')}
        aria-label={`Show ${mention.name} on the canvas`}
      >
        {label}
      </button>
    )
  }
  return (
    <span className={cn(shape, onRemove && 'pr-0.5')}>
      {label}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Leave ${mention.name} out`}
          className="hover:bg-sunken focus-visible:ring-ring/50 grid size-4 shrink-0 place-items-center rounded-full focus-visible:ring-2"
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  )
}

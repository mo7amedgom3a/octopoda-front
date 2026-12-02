import { cn } from '@/shared/lib/utils'

import type { Diff } from './diff-styles'

const MARK: Record<Diff, { glyph: string; label: string; cls: string }> = {
  added: { glyph: '+', label: 'Added', cls: 'bg-diff-added-bg text-diff-added-fg' },
  changed: { glyph: '~', label: 'Changed', cls: 'bg-diff-changed-bg text-diff-changed-fg' },
  removed: { glyph: '−', label: 'Removed', cls: 'bg-diff-removed-bg text-diff-removed-fg' },
}

/** Corner tag: glyph + word, never color alone (README §4). */
export function DiffMark({ diff, className }: { diff: Diff; className?: string }) {
  const m = MARK[diff]
  return (
    <span
      className={cn(
        'text-2xs pointer-events-none absolute -top-2.5 right-2 z-10 inline-flex h-5 items-center gap-1 rounded-full px-1.5 font-medium',
        m.cls,
        className,
      )}
      data-diff={diff}
    >
      <span className="font-mono">{m.glyph}</span>
      {m.label}
    </span>
  )
}

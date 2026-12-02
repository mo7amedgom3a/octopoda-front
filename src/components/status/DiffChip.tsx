import { cn } from '@/shared/lib/utils'

/** `+3 ~1 −0`: glyph + number + color, never color alone. Zero counts are dimmed. */
export function DiffChip({
  added = 0,
  changed = 0,
  removed = 0,
  className,
}: {
  added?: number
  changed?: number
  removed?: number
  className?: string
}) {
  const parts = [
    { glyph: '+', n: added, cls: 'text-diff-added-fg', label: 'added' },
    { glyph: '~', n: changed, cls: 'text-diff-changed-fg', label: 'changed' },
    { glyph: '−', n: removed, cls: 'text-diff-removed-fg', label: 'removed' },
  ]
  return (
    <span
      className={cn(
        'bg-sunken text-2xs tabular inline-flex h-5 items-center gap-1.5 rounded-full px-2 font-mono',
        className,
      )}
      aria-label={parts.map((p) => `${p.n} ${p.label}`).join(', ')}
    >
      {parts.map((p) => (
        <span key={p.glyph} className={p.n ? p.cls : 'text-ink-4'}>
          {p.glyph}
          {p.n}
        </span>
      ))}
    </span>
  )
}

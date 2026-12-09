import { cn } from '@/shared/lib/utils'

const SOURCES = {
  canvas: { label: 'Canvas', dot: 'bg-src-canvas' },
  dsl: { label: '.octo', dot: 'bg-src-dsl' },
  agent: { label: 'Agent', dot: 'bg-src-agent' },
  mcp: { label: 'MCP', dot: 'bg-src-mcp' },
  import: { label: 'Import', dot: 'bg-src-import' },
  restore: { label: 'Restore', dot: 'bg-src-restore' },
  fix: { label: 'Fix', dot: 'bg-src-fix' },
  ci: { label: 'Git', dot: 'bg-src-import' },
} as const

export type ProvenanceSource = keyof typeof SOURCES

/** Where a change came from: colored dot + word. Unknown sources show their raw name. */
export function ProvenanceTag({
  source,
  detail,
  className,
}: {
  source: string
  /** e.g. the MCP client name or the import file. */
  detail?: string | null
  className?: string
}) {
  const s = SOURCES[source as ProvenanceSource]
  return (
    <span
      className={cn(
        'bg-sunken text-2xs text-ink-2 inline-flex h-5 items-center gap-1.5 rounded-full px-2 font-medium',
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', s?.dot ?? 'bg-src-canvas')} aria-hidden />
      {s?.label ?? source}
      {detail && <span className="text-ink-3 font-mono">{detail}</span>}
    </span>
  )
}

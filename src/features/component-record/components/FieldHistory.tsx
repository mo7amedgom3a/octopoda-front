import { History } from 'lucide-react'

import { RelativeTime } from '@/components/data'
import { ProvenanceTag } from '@/components/status'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import type { ProvenanceEntry } from '../api/schema'
import { describeProvenance, provenanceSource } from '../provenance'

/** Who set this field, when, and how — newest first. */
export function FieldHistory({ label, entries }: { label: string; entries: ProvenanceEntry[] }) {
  const latest = entries[0]
  if (!latest) return null
  return (
    <Popover>
      <PopoverTrigger
        className="text-2xs text-ink-3 hover:text-ink focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded-sm focus-visible:ring-2 focus-visible:outline-none"
        aria-label={`History of ${label}`}
      >
        <span
          className={`size-1.5 rounded-full ${dot(provenanceSource(latest.source))}`}
          aria-hidden
        />
        {describeProvenance(latest)}
        <History className="size-3" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <p className="border-b px-3 py-2 text-xs font-medium">{label}</p>
        <ol className="max-h-64 divide-y overflow-auto">
          {entries.map((e, i) => (
            <li key={`${e.changeSetId}-${i}`} className="space-y-1 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <ProvenanceTag source={provenanceSource(e.source)} />
                {e.revision != null && (
                  <span className="text-2xs text-ink-3 font-mono">rev {e.revision}</span>
                )}
              </div>
              <p>{describeProvenance(e)}</p>
              <p className="text-ink-3">
                {e.actor?.name ?? e.actor?.id ?? 'Someone'} · <RelativeTime value={e.recordedAt} />
              </p>
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  )
}

function dot(source: string) {
  const map: Record<string, string> = {
    canvas: 'bg-src-canvas',
    dsl: 'bg-src-dsl',
    agent: 'bg-src-agent',
    mcp: 'bg-src-mcp',
    import: 'bg-src-import',
    restore: 'bg-src-restore',
    fix: 'bg-src-fix',
  }
  return map[source] ?? 'bg-src-canvas'
}

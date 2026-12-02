import { RelativeTime } from '@/components/data'
import { ProvenanceTag } from '@/components/status'

import type { ComponentRecord } from '../api/schema'
import { describeProvenance, editsOf, provenanceSource } from '../provenance'
import { Section } from './Section'

/** Every change to this component, one row per edit (change set), newest first. */
export function HistorySection({ record }: { record: ComponentRecord }) {
  const edits = editsOf(record.provenance)
  if (edits.length === 0) return null
  return (
    <Section title="History">
      <ol className="space-y-2.5" aria-label="History">
        {edits.slice(0, 20).map(({ entry, paths }, i) => (
          <li key={`${entry.changeSetId ?? i}`} className="space-y-0.5 text-xs">
            <div className="flex items-center gap-2">
              <ProvenanceTag source={provenanceSource(entry.source)} />
              <span className="min-w-0 flex-1 truncate">{describeProvenance(entry)}</span>
              {entry.revision != null && (
                <span className="text-2xs text-ink-4 font-mono">rev {entry.revision}</span>
              )}
            </div>
            <p className="text-2xs text-ink-3 truncate pl-1 font-mono" title={paths.join(', ')}>
              {paths.includes('created') ? 'created' : paths.join(', ')}
            </p>
            <p className="text-2xs text-ink-4 pl-1">
              {entry.actor?.name ?? 'Someone'} · <RelativeTime value={entry.recordedAt} />
            </p>
          </li>
        ))}
      </ol>
    </Section>
  )
}

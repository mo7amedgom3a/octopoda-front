import { useGraphStore } from '@/stores/graph'

import type { ComponentRecord } from '../api/schema'
import { Section } from './Section'

/** Children (containers) and companions (IAM role, log group… created alongside). Read-only. */
export function RelatedSection({ record }: { record: ComponentRecord }) {
  const select = useGraphStore((s) => s.select)
  const groups = [
    { title: 'Contains', items: record.children },
    { title: 'Companions', items: record.companions },
  ].filter((g) => g.items.length > 0)
  if (groups.length === 0) return null
  return (
    <>
      {groups.map((g) => (
        <Section key={g.title} title={`${g.title} (${g.items.length})`}>
          <ul className="space-y-0.5">
            {g.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => select([item.id])}
                  className="hover:bg-muted flex w-full items-center justify-between gap-2 rounded-sm px-1 py-1 text-left text-sm"
                >
                  <span className="truncate">{item.handle}</span>
                  <span className="text-2xs text-ink-3 shrink-0 font-mono">{item.kind}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </>
  )
}

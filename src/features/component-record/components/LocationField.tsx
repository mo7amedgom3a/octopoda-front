import { useQuery } from '@tanstack/react-query'

import { canPlace } from '@/canvas/rules'
import { submitUiActions } from '@/services/changeset.service'
import { catalogQuery } from '@/shared/api/catalog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { useDisplayGraph } from '@/stores/graph'

import type { ComponentRecord } from '../api/schema'
import { Section } from './Section'

const TOP = '__top__'

/** Where the component lives (re-parent). Only containers the catalog allows are offered. */
export function LocationField({
  record,
  readOnly,
}: {
  record: ComponentRecord
  readOnly?: string
}) {
  const catalog = useQuery(catalogQuery())
  const graph = useDisplayGraph()
  const c = record.component
  const current = c.parent?.id ?? TOP
  if (!catalog.data || !graph) return null
  const options = Object.values(graph.components)
    .filter(
      (p) =>
        p.id !== c.id &&
        canPlace(catalog.data, c.kind, p.kind).ok &&
        catalog.data.get(p.kind)?.isContainer,
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  const topOk = canPlace(catalog.data, c.kind, null).ok
  if (options.length === 0 && current === TOP) return null
  const label = (id: string) =>
    id === TOP ? 'Canvas (top level)' : (graph.components[id]?.name ?? c.parent?.handle ?? id)
  return (
    <Section title="Location">
      <Select
        value={current}
        disabled={Boolean(readOnly)}
        onValueChange={(v) =>
          void submitUiActions(
            [{ type: 'move', componentId: c.id, parentId: v === TOP ? null : v }],
            {
              label: `Move ${c.name}`,
            },
          )
        }
      >
        <SelectTrigger size="sm" className="w-full text-sm" aria-label="Location">
          <SelectValue>{label(current)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {topOk && <SelectItem value={TOP}>Canvas (top level)</SelectItem>}
          {options.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}{' '}
              <span className="text-ink-3">
                · {catalog.data.get(p.kind)?.displayName ?? p.kind}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Section>
  )
}

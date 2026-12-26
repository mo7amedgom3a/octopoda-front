/** A drawing the agent prepared, next to the one that is there: what is new, changed or going. */
import type { CanvasDraftOut } from '@/shared/api/sdk'

import { type Drawing, EMPTY } from './document'

export type DrawnDiff = 'added' | 'changed' | 'removed'
export interface DrawingPreview {
  doc: Drawing
  diff: ReadonlyMap<string, DrawnDiff>
}

/** The page as the draft would draw it. What it removes is still shown, faded. */
export function previewDrawing(
  draft: Pick<CanvasDraftOut, 'drawing' | 'changes'>,
  now: Drawing | null | undefined,
): DrawingPreview {
  const stored = now ?? EMPTY
  if (!draft.drawing) return { doc: stored, diff: new Map() }
  const { added, changed, removed } = draft.changes
  const gone = new Set(removed)
  const diff = new Map<string, DrawnDiff>([
    ...changed.map((id) => [id, 'changed'] as const),
    ...added.map((id) => [id, 'added'] as const),
    ...removed.map((id) => [id, 'removed'] as const),
  ])
  return {
    doc: {
      items: [...draft.drawing.items, ...stored.items.filter((i) => gone.has(i.id))],
      connectors: [...draft.drawing.connectors, ...stored.connectors.filter((c) => gone.has(c.id))],
    },
    diff,
  }
}

const some = (n: number, words: string) => (n > 0 ? [`${n} ${words}`] : [])

/** "2 added, 1 changed, 1 component restyled". */
export const draftCounts = (counts: {
  added?: number
  changed?: number
  removed?: number
  components?: number
}) =>
  [
    ...some(counts.added ?? 0, 'added'),
    ...some(counts.changed ?? 0, 'changed'),
    ...some(counts.removed ?? 0, 'removed'),
    ...some(
      counts.components ?? 0,
      counts.components === 1 ? 'component restyled' : 'components restyled',
    ),
  ].join(', ')

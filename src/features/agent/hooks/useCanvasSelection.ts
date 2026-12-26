import { useMemo, useState } from 'react'

import { drawingKey, useDrawing } from '@/canvas/drawing/store'
import { MAX_MENTIONS, type Mention } from '@/shared/lib/mentions'
import { useGraphStore } from '@/stores/graph'

import { mentionOf } from '@/canvas/mentions'

/** What is selected on the open page, as mentions. One can be left out until the selection changes. */
export function useCanvasSelection(arcId: string, page: string | null) {
  const ids = useGraphStore((s) => s.selection.ids)
  const components = useGraphStore((s) => s.committed?.components)
  const drawn = useDrawing((s) => s.selection)
  const doc = useDrawing((s) => (page ? s.pages[drawingKey(arcId, page)]?.doc : undefined))
  const all = useMemo(
    () =>
      page
        ? [...ids, ...drawn].map((id) => mentionOf(arcId, page, id)).filter((m) => m !== null)
        : [],
    // `components` and `doc` hold the names mentionOf reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [arcId, page, ids, drawn, components, doc],
  )
  const key = [...ids, ...drawn].join()
  const [out, setOut] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] })
  const left = out.key === key ? out.ids : []
  const selected: Mention[] = all.filter((m) => !left.includes(m.id)).slice(0, MAX_MENTIONS)
  return { selected, leaveOut: (id: string) => setOut({ key, ids: [...left, id] }) }
}

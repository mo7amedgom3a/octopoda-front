/**
 * Saves drawings: a moment after the last edit, one save at a time per page. Each save names the
 * revision it was made from; when someone else saved first, both people's work is merged and saved
 * again. Nothing here touches the graph.
 */
import { toast } from 'sonner'

import { type Drawing, merge } from '@/canvas/drawing/document'
import { type DrawingKey, useDrawing } from '@/canvas/drawing/store'
import { errorMessage } from '@/components/feedback'
import { isApiError } from '@/shared/api/errors'
import {
  getViewV1ArchitecturesArchitectureViewGet,
  putDrawingV1ArchitecturesArchitectureDrawingPut,
  unwrap,
} from '@/shared/api/sdk'

export const DRAWING_MOVED = 'OCTO_LAY_409_DRAWING_MOVED'
export const SAVE_DELAY_MS = 600
const RETRY_MS = 5_000
const MERGES = 5

const timers = new Map<DrawingKey, ReturnType<typeof setTimeout>>()
const saving = new Map<DrawingKey, Promise<void>>()

const split = (key: DrawingKey) => {
  const at = key.indexOf('/')
  return { architecture: key.slice(0, at), view: key.slice(at + 1) }
}

const put = (key: DrawingKey, doc: Drawing, expectedRevision: number) => {
  const { architecture, view } = split(key)
  return unwrap(
    putDrawingV1ArchitecturesArchitectureDrawingPut({
      path: { architecture },
      query: { view },
      body: { expectedRevision, items: [...doc.items], connectors: [...doc.connectors] },
      throwOnError: true,
    }),
  )
}

async function theirs(key: DrawingKey): Promise<Drawing & { revision: number }> {
  const { architecture, view } = split(key)
  const now = await unwrap(
    getViewV1ArchitecturesArchitectureViewGet({
      path: { architecture },
      query: { view },
      throwOnError: true,
    }),
  )
  return now.drawing ?? { revision: 0, items: [], connectors: [] }
}

const unsaved = (key: DrawingKey) => {
  const page = useDrawing.getState().pages[key]
  return page && page.doc !== page.saved ? page : null
}

async function save(key: DrawingKey) {
  let merges = 0
  for (let page = unsaved(key); page; page = unsaved(key)) {
    try {
      const out = await put(key, page.doc, page.revision)
      useDrawing.getState().stored(key, page.doc, out.revision)
    } catch (error) {
      if (!isApiError(error) || error.code !== DRAWING_MOVED || ++merges > MERGES) throw error
      const other = await theirs(key)
      const mine = useDrawing.getState().pages[key]!
      const saved = { items: other.items, connectors: other.connectors }
      useDrawing.getState().rebased(key, merge(mine.saved, mine.doc, saved), saved, other.revision)
    }
  }
}

/** Save now. Edits made meanwhile are saved too before it settles. */
export function flushDrawing(key: DrawingKey): Promise<void> {
  clearTimeout(timers.get(key))
  timers.delete(key)
  const running = saving.get(key)
  if (running) return running
  if (!unsaved(key)) return Promise.resolve()
  const run = save(key)
    .catch((error: unknown) => {
      toast.error(`Your drawing isn't saved: ${errorMessage(error)}`, { id: `drawing:${key}` })
      // The edits are still here. A refused document won't pass later; anything else might.
      const refused = isApiError(error) && error.status >= 400 && error.status < 500
      if (!refused) schedule(key, RETRY_MS)
    })
    .finally(() => saving.delete(key))
  saving.set(key, run)
  return run
}

function schedule(key: DrawingKey, delay: number) {
  clearTimeout(timers.get(key))
  timers.set(
    key,
    setTimeout(() => void flushDrawing(key), delay),
  )
}

/** Watch the drawings and save what changes. Returns a stop function that saves what is left. */
export function autosaveDrawings(): () => void {
  const stop = useDrawing.subscribe((now, before) => {
    if (now.pages === before.pages) return
    for (const [key, page] of Object.entries(now.pages)) {
      if (page.doc !== page.saved && page.doc !== before.pages[key]?.doc)
        schedule(key, SAVE_DELAY_MS)
    }
  })
  const leave = () => {
    for (const key of [...timers.keys()]) void flushDrawing(key)
  }
  window.addEventListener('pagehide', leave)
  return () => {
    stop()
    window.removeEventListener('pagehide', leave)
    leave()
  }
}

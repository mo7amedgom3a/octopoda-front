import { LayoutGrid } from 'lucide-react'

import { frameLabel } from '@/canvas/layout/frames'
import { sendCanvasCommand } from '@/shared/lib/canvas-commands'
import { Button } from '@/shared/ui/button'

import type { LayoutDraftReport, Metrics } from '../lib/layout-draft'

const size = (m?: Metrics | null) =>
  m?.width && m.height ? `${Math.round(m.width)} × ${Math.round(m.height)}` : '–'

export function LayoutDraftCard({ report }: { report: LayoutDraftReport }) {
  const after = report.after ?? {}
  const before = report.before
  return (
    <div className="bg-surface rounded-lg border p-3" data-testid="layout-draft-card">
      <p className="flex items-center gap-2 text-sm font-medium">
        <LayoutGrid className="size-4" /> Layout draft
      </p>
      <p className="text-ink-3 tabular mt-1 text-xs">
        {frameLabel(report.board?.frame)} · {size(after)} · {after.crossings ?? 0} crossing
        {after.crossings === 1 ? '' : 's'}
        {before && (
          <>
            {' '}
            (now {size(before)}, {before.crossings ?? 0})
          </>
        )}
        {report.changes?.moved != null && <> · {report.changes.moved} move</>}
        {report.changes?.hiddenAdded ? <>, {report.changes.hiddenAdded} hidden</> : null}
      </p>
      <Button
        size="sm"
        className="mt-2"
        onClick={() => sendCanvasCommand({ type: 'preview-layout', draftId: report.draftId! })}
      >
        Preview on canvas
      </Button>
    </div>
  )
}

import { LayoutGrid } from 'lucide-react'

import { frameLabel } from '@/canvas/layout/frames'
import { sendCanvasCommand } from '@/shared/lib/canvas-commands'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'

import type { LayoutDraftReport, Metrics } from '../lib/layout-draft'

const size = (m?: Metrics | null) =>
  m?.width && m.height ? `${Math.round(m.width)} × ${Math.round(m.height)}` : '–'

export function LayoutDraftCard({ report }: { report: LayoutDraftReport }) {
  const after = report.after ?? {}
  const before = report.before
  const options = report.options ?? []
  const preview = (draftId: string) => sendCanvasCommand({ type: 'preview-layout', draftId })
  return (
    <div className="bg-surface rounded-lg border p-3" data-testid="layout-draft-card">
      <p className="flex items-center gap-2 text-sm font-medium">
        <LayoutGrid className="size-4" />
        {options.length > 1 ? `${options.length} ways to arrange it` : 'Layout draft'}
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
      {options.length > 1 ? (
        <ul className="mt-2 divide-y rounded-md border" aria-label="Arrangements">
          {options.map((option) => (
            <li key={option.draftId} className="flex items-start gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {option.title}
                  {option.recommended && <Badge className="ml-2">Recommended</Badge>}
                </p>
                <p className="text-ink-3 text-xs">{option.reason}</p>
              </div>
              <Button
                size="sm"
                variant={option.recommended ? 'default' : 'outline'}
                aria-label={`Preview ${option.title}`}
                onClick={() => preview(option.draftId)}
              >
                Preview
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Button size="sm" className="mt-2" onClick={() => preview(report.draftId!)}>
          Preview on canvas
        </Button>
      )}
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Shapes } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { draftCounts } from '@/canvas/drawing/preview'
import { errorMessage } from '@/components/feedback'
import { canvasDraftQuery, revertCanvasDraft } from '@/features/architecture-canvas'
import { usePermission } from '@/shared/auth/permissions'
import { sendCanvasCommand } from '@/shared/lib/canvas-commands'
import { Button } from '@/shared/ui/button'

import type { CanvasDraftReport } from '../lib/canvas-draft'

const SETTLED = { applied: 'Applied', reverted: 'Taken back', discarded: 'Discarded' } as const

/** Drawings and looks the agent prepared: look at them on the canvas, and take them back later. */
export function CanvasDraftCard({ arcId, report }: { arcId: string; report: CanvasDraftReport }) {
  const draft = useQuery(canvasDraftQuery(arcId, report.draftId))
  const canEdit = usePermission('edit')
  const [busy, setBusy] = useState(false)
  const status = draft.data?.status ?? 'draft'
  const revert = async () => {
    setBusy(true)
    try {
      await revertCanvasDraft(arcId, report.draftId)
      toast.success('Taken back')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="bg-surface rounded-lg border p-3" data-testid="canvas-draft-card">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Shapes className="size-4" />
        Canvas preview
        {status !== 'draft' && <span className="text-ink-3 font-normal"> · {SETTLED[status]}</span>}
      </p>
      <p className="text-ink-3 tabular mt-1 text-xs">{draftCounts(report.counts ?? {})}</p>
      {status === 'draft' && (
        <Button
          size="sm"
          className="mt-2"
          onClick={() => sendCanvasCommand({ type: 'preview-canvas', draftId: report.draftId })}
        >
          Preview on canvas
        </Button>
      )}
      {status === 'applied' && canEdit && (
        <Button
          size="sm"
          variant="outline"
          className="mt-2"
          disabled={busy}
          onClick={() => void revert()}
        >
          Revert
        </Button>
      )}
    </div>
  )
}

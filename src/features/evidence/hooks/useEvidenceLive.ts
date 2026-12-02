import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toast } from 'sonner'

import { keys } from '@/shared/api/keys'
import { onRealtime, onResync } from '@/services/realtime.service'

/**
 * Evidence is live, not polled: `job.progress` refreshes the run (services/realtime.service.ts),
 * `run.finished` refreshes findings and cost. This hook adds the toast for the run the page is
 * following and refetches after a socket gap, when events were not replayed.
 */
export function useEvidenceLive(
  architectureId: string,
  runId: string | null | undefined,
) {
  const qc = useQueryClient()

  useEffect(() => {
    const off = onRealtime('run.finished', (event) => {
      if (event.architectureId && event.architectureId !== architectureId) return
      const finished = typeof event.payload.runId === 'string' ? event.payload.runId : null
      if (finished) void qc.invalidateQueries({ queryKey: keys.run(finished) })
      if (!finished || (runId && finished !== runId)) return
      const status = typeof event.payload.status === 'string' ? event.payload.status : ''
      const findings =
        typeof event.payload.findings === 'number' ? event.payload.findings : null
      if (status === 'passed') {
        toast.success('Scan finished', {
          description:
            findings == null
              ? 'Findings and cost are up to date.'
              : `${findings} finding${findings === 1 ? '' : 's'} · cost updated`,
        })
      } else if (status && status !== 'cancelled') {
        toast.error('The scan did not pass', {
          description: 'Open the run steps for the failing tool.',
        })
      }
    })

    const offResync = onResync((id) => {
      if (id !== architectureId) return
      void qc.invalidateQueries({ queryKey: ['findings', architectureId] })
      void qc.invalidateQueries({ queryKey: keys.estimate(architectureId) })
      if (runId) void qc.invalidateQueries({ queryKey: keys.run(runId) })
    })

    return () => {
      off()
      offResync()
    }
  }, [architectureId, runId, qc])
}

import type { JobStep } from '@/components/feedback'
import type { ImportJobOut, ImportLogEntryOut } from '@/shared/api/sdk'

export const RUNNING = new Set(['queued', 'running'])

export const STEPS = ['Remove secrets', 'Map resources to components', 'Prepare the proposal']

/**
 * How many steps a `job.progress` row says are finished. The runner writes `sanitize` and `map`
 * when they end, `propose` just before proposing, and `done` at the end.
 */
const FINISHED: Record<string, number> = { sanitize: 1, map: 2, propose: 2, done: 3 }

export function importSteps(job: ImportJobOut, log: ImportLogEntryOut[]): JobStep[] {
  const finished =
    job.status === 'succeeded'
      ? STEPS.length
      : log.reduce((n, e) => Math.max(n, FINISHED[String(e.payload.step ?? '')] ?? 0), 0)
  const stopped = !RUNNING.has(job.status) && job.status !== 'succeeded'
  return STEPS.map((name, i) => ({
    name,
    status:
      i < finished
        ? 'done'
        : i > finished
          ? 'pending'
          : stopped
            ? 'failed'
            : job.status === 'queued'
              ? 'pending'
              : 'running',
  }))
}

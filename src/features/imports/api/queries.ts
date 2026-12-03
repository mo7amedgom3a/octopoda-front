import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getImportV1ImportsImportIdGet,
  importLogsV1ImportsImportIdLogsGet,
  type ImportJobOut,
  unwrap,
} from '@/shared/api/sdk'

import { RUNNING } from '../lib/steps'

/** One job. Realtime `job.progress` refreshes it; polling is only the fallback while it runs. */
export const importJobQuery = (jobId: string) =>
  queryOptions({
    queryKey: keys.importJob(jobId),
    queryFn: () =>
      unwrap(getImportV1ImportsImportIdGet({ path: { import_id: jobId }, throwOnError: true })),
    refetchInterval: (q) =>
      RUNNING.has((q.state.data as ImportJobOut | undefined)?.status ?? 'queued') ? 3000 : false,
  })

/** The job's progress log (the same `job.progress` rows the socket carries). */
export const importLogsQuery = (jobId: string) =>
  queryOptions({
    queryKey: [...keys.importJob(jobId), 'logs'] as const,
    queryFn: () =>
      unwrap(
        importLogsV1ImportsImportIdLogsGet({
          path: { import_id: jobId },
          query: { limit: 100 },
          throwOnError: true,
        }),
      ),
    select: (page) => page.data,
  })

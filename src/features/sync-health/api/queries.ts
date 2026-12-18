import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  listAdaptersV1AdaptersGet,
  projectSyncAttemptsV1ProjectsProjectSyncAttemptsGet,
  unwrap,
} from '@/shared/api/sdk'

const PAGE_SIZE = 25

/** Adapter attempts for a project, newest first; `component` narrows to one adapter. */
export const syncAttemptsQuery = (projectId: string, component?: string) =>
  infiniteQueryOptions({
    queryKey: keys.syncAttempts(projectId, { component: component ?? null }),
    queryFn: ({ pageParam }) =>
      unwrap(
        projectSyncAttemptsV1ProjectsProjectSyncAttemptsGet({
          path: { project: projectId },
          query: { component, cursor: pageParam, limit: PAGE_SIZE },
          throwOnError: true,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

/** The adapter registry: every manifest, disabled ones included. It changes only on deploy. */
export const adaptersQuery = () =>
  queryOptions({
    queryKey: keys.adapters(),
    queryFn: () => unwrap(listAdaptersV1AdaptersGet({ throwOnError: true })),
    staleTime: 10 * 60_000,
  })

import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  diffVersionsV1ArchitecturesArchitectureDiffGet,
  findingsDeltaV1ArchitecturesArchitectureFindingsDeltaGet,
  getVersionV1ArchitecturesArchitectureVersionsVersionGet,
  listVersionsV1ArchitecturesArchitectureVersionsGet,
  rangeCommentV1ArchitecturesArchitecturePrCommentGet,
  unwrap,
} from '@/shared/api/sdk'

const PAGE_SIZE = 50

/** Newest first; the timeline loads older versions on demand. */
export const versionListQuery = (architectureId: string) =>
  infiniteQueryOptions({
    queryKey: keys.versionTimeline(architectureId),
    queryFn: ({ pageParam }) =>
      unwrap(
        listVersionsV1ArchitecturesArchitectureVersionsGet({
          path: { architecture: architectureId },
          query: { cursor: pageParam, limit: PAGE_SIZE },
          throwOnError: true,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

export const versionGraphQuery = (architectureId: string, versionId: string) =>
  queryOptions({
    queryKey: keys.versionGraph(architectureId, versionId),
    queryFn: () =>
      unwrap(
        getVersionV1ArchitecturesArchitectureVersionsVersionGet({
          path: { architecture: architectureId, version: versionId },
          throwOnError: true,
        }),
      ),
    staleTime: 60_000,
  })

export const versionDiffQuery = (architectureId: string, from: number, to: number) =>
  queryOptions({
    queryKey: keys.versionDiff(architectureId, from, to),
    queryFn: () =>
      unwrap(
        diffVersionsV1ArchitecturesArchitectureDiffGet({
          path: { architecture: architectureId },
          query: { from, to },
          throwOnError: true,
        }),
      ),
    staleTime: 60_000,
  })

export const findingsDeltaQuery = (architectureId: string, from: string, to: string) =>
  queryOptions({
    queryKey: keys.findingsDelta(architectureId, from, to),
    queryFn: () =>
      unwrap(
        findingsDeltaV1ArchitecturesArchitectureFindingsDeltaGet({
          path: { architecture: architectureId },
          query: { from, to },
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
  })

/** The PR comment a pull request from `from` to `to` would carry (component diff, findings, cost). */
export const prCommentQuery = (architectureId: string, from: string, to: string) =>
  queryOptions({
    queryKey: keys.prComment(architectureId, from, to),
    queryFn: () =>
      unwrap(
        rangeCommentV1ArchitecturesArchitecturePrCommentGet({
          path: { architecture: architectureId },
          query: { from, to },
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
  })

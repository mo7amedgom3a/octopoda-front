import { queryOptions } from '@tanstack/react-query'

import { IDEMPOTENCY_HEADER, newIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import {
  compileTextV1ArchitecturesArchitectureDslCompilePost,
  formatTextV1DslFormatPost,
  headTextV1ArchitecturesArchitectureDslGet,
  languageV1DslLanguageGet,
  listVersionsV1ArchitecturesArchitectureVersionsGet,
  submitChangeSetV1ArchitecturesArchitectureChangeSetsPost,
  unwrap,
  versionTextV1ArchitecturesArchitectureVersionsVersionDslGet,
} from '@/shared/api/sdk'
import type { ChangeSetIn } from '@/shared/api/sdk'

import type { OctoLanguage } from './language'

/** The head `.octo` (canonical text at a revision). Conditional GET via the ETag cache. */
export const dslQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.dsl(arcId),
    queryFn: () =>
      unwrap(
        headTextV1ArchitecturesArchitectureDslGet({
          path: { architecture: arcId },
          throwOnError: true,
        }),
      ),
    staleTime: 0,
  })

export const languageQuery = () =>
  queryOptions({
    queryKey: ['dsl', 'language'],
    queryFn: async () =>
      (await unwrap(languageV1DslLanguageGet({ throwOnError: true }))) as unknown as OctoLanguage,
    staleTime: Infinity,
    gcTime: Infinity,
  })

export const versionDslQuery = (arcId: string, versionId: string) =>
  queryOptions({
    queryKey: [...keys.dsl(arcId), { version: versionId }],
    queryFn: () =>
      unwrap(
        versionTextV1ArchitecturesArchitectureVersionsVersionDslGet({
          path: { architecture: arcId, version: versionId },
          throwOnError: true,
        }),
      ),
    staleTime: Infinity,
  })

export const versionsQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.versions(arcId),
    queryFn: async () =>
      (
        await unwrap(
          listVersionsV1ArchitecturesArchitectureVersionsGet({
            path: { architecture: arcId },
            throwOnError: true,
          }),
        )
      ).data,
  })

export function compileOcto(arcId: string, text: string, signal?: AbortSignal) {
  return unwrap(
    compileTextV1ArchitecturesArchitectureDslCompilePost({
      path: { architecture: arcId },
      body: { text },
      signal,
      throwOnError: true,
    }),
  )
}

export async function formatOcto(text: string) {
  return unwrap(formatTextV1DslFormatPost({ body: { text }, throwOnError: true }))
}

/** Save: one change set with the compiled ops, at the revision they were compiled against. */
export function submitOcto(
  arcId: string,
  body: { baseRevision: number; ops: ChangeSetIn['ops']; ref: string },
) {
  return unwrap(
    submitChangeSetV1ArchitecturesArchitectureChangeSetsPost({
      path: { architecture: arcId },
      body: {
        baseRevision: body.baseRevision,
        ops: body.ops,
        source: { component: 'dsl', ref: body.ref },
      },
      headers: { [IDEMPOTENCY_HEADER]: newIntentKey() },
      throwOnError: true,
    }),
  )
}

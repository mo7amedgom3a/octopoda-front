import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { newIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import { startImportV1ProjectsProjectImportsPost, unwrap } from '@/shared/api/sdk'

/**
 * Upload a plan. One Idempotency-Key per file: retrying the same file replays the same job, a new
 * file gets a new key (the server answers 409 if one key is reused for different bytes).
 */
export function useStartImport(projectId: string, arcId: string) {
  const qc = useQueryClient()
  const keyOf = useRef(new WeakMap<File, string>())
  return useMutation({
    mutationFn: (file: File) => {
      let key = keyOf.current.get(file)
      if (!key) keyOf.current.set(file, (key = newIntentKey()))
      return unwrap(
        startImportV1ProjectsProjectImportsPost({
          path: { project: projectId },
          body: { architecture: arcId, file },
          headers: { 'Idempotency-Key': key },
          // The generated validator types the file as a string (OpenAPI binary); the server checks it.
          requestValidator: undefined,
          throwOnError: true,
        }),
      )
    },
    onSuccess: (job) => qc.setQueryData(keys.importJob(job.id), job),
  })
}

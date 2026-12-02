import { useMutation, useQueryClient } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  restoreVersionV1ArchitecturesArchitectureVersionsVersionRestorePost,
  unwrap,
} from '@/shared/api/sdk'

/** Restore a version as a proposal; the head is untouched until the proposal is accepted. */
export function useRestoreVersion(architectureId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ versionId, title }: { versionId: string; title?: string }) =>
      unwrap(
        restoreVersionV1ArchitecturesArchitectureVersionsVersionRestorePost({
          path: { architecture: architectureId, version: versionId },
          body: title ? { title } : undefined,
          throwOnError: true,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.versions(architectureId) })
      void queryClient.invalidateQueries({ queryKey: ['proposals', architectureId] })
    },
  })
}

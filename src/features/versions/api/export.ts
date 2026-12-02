import { queryOptions, useMutation } from '@tanstack/react-query'

import { useIntentKey } from '@/shared/api/idempotency'
import {
  exportArtifactV1ExportsExportIdArtifactGet,
  getExportV1ExportsExportIdGet,
  startExportV1ArchitecturesArchitectureVersionsVersionExportsPost,
  unwrap,
} from '@/shared/api/sdk'

/** Start a deterministic Terraform export for one version (engineer+; one intent per click). */
export function useStartExport(architectureId: string) {
  const intent = useIntentKey()
  const mutation = useMutation({
    mutationFn: (versionId: string) =>
      unwrap(
        startExportV1ArchitecturesArchitectureVersionsVersionExportsPost({
          path: { architecture: architectureId, version: versionId },
          body: { target: 'terraform' },
          headers: intent.headers(),
          throwOnError: true,
        }),
      ),
    onSuccess: () => intent.reset(),
  })
  return { ...mutation, resetIntent: intent.reset }
}

/** Poll one export job while it is queued/running; stop as soon as it is terminal. */
export function exportQuery(exportId: string | null) {
  return queryOptions({
    queryKey: ['export', exportId],
    queryFn: () =>
      unwrap(
        getExportV1ExportsExportIdGet({ path: { export_id: exportId! }, throwOnError: true }),
      ),
    enabled: Boolean(exportId),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'succeeded' || status === 'failed' ? false : 1_000
    },
  })
}

/** Download the zip the job produced (the local API streams it; S3 presigns it). */
export async function downloadExport(exportId: string, downloadUrl?: string | null) {
  if (downloadUrl) {
    window.open(downloadUrl, '_blank', 'noopener,noreferrer')
    return
  }
  const response = await exportArtifactV1ExportsExportIdArtifactGet({
    path: { export_id: exportId },
    parseAs: 'blob',
    throwOnError: true,
  })
  const blob = response.data as Blob
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `octopoda-${exportId}.zip`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

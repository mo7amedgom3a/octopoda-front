import { getArtifactV1RunsRunArtifactsNameGet } from '@/shared/api/sdk'

/**
 * Fetch a sanitized artifact through the generated client (auth + base URL) as bytes, then hand it
 * to the browser. `parseAs: 'blob'` skips the JSON parse, so a large scanner report is not decoded.
 */
export async function downloadArtifact(runId: string, name: string): Promise<void> {
  const result = (await getArtifactV1RunsRunArtifactsNameGet({
    path: { run: runId, name },
    parseAs: 'blob',
    responseStyle: 'fields',
    throwOnError: true,
  })) as unknown as { data: Blob }

  const url = URL.createObjectURL(result.data)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

import { useQuery } from '@tanstack/react-query'
import { Download, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/shared/ui/button'

import { downloadExport, exportQuery, useStartExport } from '../api/export'

/**
 * M-FE-11: build the deterministic Terraform module for one version and download the zip.
 * The API runs the export as a job, so the button polls it and then saves the artifact.
 */
export function ExportButton({
  architectureId,
  versionId,
  label,
  text = 'Export Terraform',
  testId = 'export-terraform',
}: {
  architectureId: string
  versionId: string
  /** Used in the tooltip. */
  label: string
  /** Button text when idle. */
  text?: string
  testId?: string
}) {
  const start = useStartExport(architectureId)
  const [exportId, setExportId] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const job = useQuery(exportQuery(exportId))

  useEffect(() => {
    if (!exportId || !job.data) return
    if (job.data.status === 'failed') {
      toast.error('Terraform export failed', {
        description: String(
          job.data.diagnostics?.[0]?.message ?? 'The job did not produce a module.',
        ),
      })
      // The job is terminal; clearing the id re-enables the button.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExportId(null)
      return
    }
    if (job.data.status !== 'succeeded') return
    let cancelled = false
    setDownloading(true)
    downloadExport(exportId, job.data.downloadUrl)
      .then(() => {
        if (!cancelled) toast.success('Terraform module downloaded')
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error('Could not download the export', {
            description: error instanceof Error ? error.message : 'Try again.',
          })
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDownloading(false)
          setExportId(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [exportId, job.data])

  const busy = start.isPending || Boolean(exportId)

  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={() =>
        start.mutate(versionId, {
          onSuccess: (created) => {
            setExportId(created.id)
            toast.info('Preparing the Terraform module…')
          },
          onError: (error: unknown) => {
            toast.error('Could not start the export', {
              description: error instanceof Error ? error.message : 'Try again.',
            })
          },
        })
      }
      title={`Download the Terraform module for ${label}`}
      data-testid={testId}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
      {busy ? (downloading ? 'Downloading…' : 'Exporting…') : text}
    </Button>
  )
}

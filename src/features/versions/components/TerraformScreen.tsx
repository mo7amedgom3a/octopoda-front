import { useInfiniteQuery } from '@tanstack/react-query'
import { FileCode2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import { versionListQuery } from '../api/queries'
import { ExportButton } from './ExportButton'
import { TerraformIcon } from './TerraformIcon'
import { TerraformModuleView } from './TerraformPreview'

/** The studio's Terraform tab: the module of any version, read-only, in Monaco. */
export function TerraformScreen({ architectureId }: { architectureId: string }) {
  const versions = useInfiniteQuery(versionListQuery(architectureId))
  const all = useMemo(
    () => versions.data?.pages.flatMap((page) => page.data) ?? [],
    [versions.data],
  )
  const [versionId, setVersionId] = useState<string | null>(null)
  const current = all.find((version) => version.id === versionId) ?? all[0] ?? null

  if (versions.isPending) return <ListSkeleton rows={6} />
  if (versions.isError) {
    return <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
  }
  if (!current) {
    return (
      <EmptyState
        icon={FileCode2}
        title="No versions yet"
        description="A Terraform module is generated from a version. Accept a change or import a plan first."
        className="m-3 rounded-lg border border-dashed py-16"
      />
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3" data-testid="terraform-screen">
      <div className="flex flex-wrap items-center gap-2">
        <TerraformIcon className="size-4" />
        <h2 className="text-sm font-medium">Terraform</h2>
        <span className="text-2xs text-ink-4">Deterministic module for the selected version</span>
        <div className="ml-auto flex items-center gap-2">
          <Select value={current.id} onValueChange={setVersionId}>
            <SelectTrigger aria-label="Terraform version" className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {all.map((version) => (
                <SelectItem key={version.id} value={version.id}>
                  {version.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ExportButton
            architectureId={architectureId}
            versionId={current.id}
            label={current.label}
          />
        </div>
      </div>
      <TerraformModuleView
        architectureId={architectureId}
        versionId={current.id}
        className="flex-1"
      />
    </div>
  )
}

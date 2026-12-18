import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Radio } from 'lucide-react'
import { useMemo } from 'react'

import { ErrorState } from '@/components/feedback'
import { architectureQuery } from '@/features/architecture-canvas'
import { proposalsQuery } from '@/features/proposals'
import { TerraformCodeControls } from '@/features/terraform-code'
import { TerraformPlanControls } from '@/features/terraform-plans'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select'

import { liveTerraformQuery, terraformModuleQuery, type TerraformSource } from '../api/preview'
import { versionListQuery } from '../api/queries'
import { ExportButton } from './ExportButton'
import { TerraformIcon } from './TerraformIcon'
import { TerraformModuleView } from './TerraformPreview'

/** `?version=ver_…` pins a version; `?proposal=prp_…` shows a proposal's diff; neither is live. */
export interface TerraformSearch {
  version?: string
  proposal?: string
}

const LIVE = 'live'

/**
 * The studio's Terraform page: the code generated from the architecture, read-only, in Monaco.
 * Live by default, so every change (canvas, `.octo`, an accepted agent proposal) shows up here.
 */
export function TerraformScreen({
  architectureId,
  search = {},
  onSearch,
}: {
  architectureId: string
  search?: TerraformSearch
  onSearch?: (next: TerraformSearch) => void
}) {
  const versions = useInfiniteQuery(versionListQuery(architectureId))
  const proposals = useQuery(proposalsQuery(architectureId))
  const architecture = useQuery(architectureQuery(architectureId))
  const all = useMemo(
    () => versions.data?.pages.flatMap((page) => page.data) ?? [],
    [versions.data],
  )
  const open = useMemo(
    () => (proposals.data ?? []).filter((proposal) => proposal.status === 'open'),
    [proposals.data],
  )

  const source: TerraformSource = search.proposal
    ? { kind: 'proposal', proposalId: search.proposal }
    : search.version
      ? { kind: 'version', versionId: search.version }
      : { kind: 'live' }
  const value =
    source.kind === 'proposal'
      ? source.proposalId
      : source.kind === 'version'
        ? source.versionId
        : LIVE
  const pinned =
    source.kind === 'version' ? all.find((version) => version.id === source.versionId) : null
  const proposal =
    source.kind === 'proposal'
      ? (proposals.data ?? []).find((item) => item.id === source.proposalId)
      : undefined
  // The newest version is what an export of "live" would freeze.
  const exportVersion = pinned ?? all[0] ?? null

  function choose(next: string) {
    if (!onSearch) return
    if (next === LIVE) onSearch({ version: undefined, proposal: undefined })
    else if (next.startsWith('prp_')) onSearch({ version: undefined, proposal: next })
    else onSearch({ version: next, proposal: undefined })
  }

  if (versions.isError) {
    return <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3" data-testid="terraform-screen">
      <div className="flex flex-wrap items-center gap-2">
        <TerraformIcon className="size-4" />
        <h2 className="text-sm font-medium">Terraform</h2>
        <span className="text-2xs text-ink-4" data-testid="terraform-source-hint">
          {source.kind === 'live' && (
            <span className="inline-flex items-center gap-1">
              <Radio className="text-diff-added size-3" aria-hidden />
              Live: follows every change to the architecture
            </span>
          )}
          {source.kind === 'version' && `Frozen module of ${pinned?.label ?? 'a version'}`}
          {source.kind === 'proposal' &&
            `What “${proposal?.title ?? 'this proposal'}” would change, against the live head`}
        </span>
        {source.kind !== 'proposal' && (
          <CodeSourceHint architectureId={architectureId} source={source} />
        )}
        <div className="ml-auto flex items-center gap-2">
          {source.kind !== 'proposal' && <TerraformCodeControls architectureId={architectureId} />}
          {source.kind !== 'proposal' && (
            <TerraformPlanControls
              architectureId={architectureId}
              projectId={architecture.data?.projectId}
            />
          )}
          <Select value={value} onValueChange={choose}>
            <SelectTrigger aria-label="Terraform source" className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={LIVE}>Live (head)</SelectItem>
              {(open.length > 0 || proposal) && (
                <>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Open proposals</SelectLabel>
                    {proposal && !open.some((item) => item.id === proposal.id) && (
                      <SelectItem value={proposal.id}>{proposal.title}</SelectItem>
                    )}
                    {open.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.title}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </>
              )}
              {source.kind === 'proposal' && !proposal && (
                <SelectItem value={source.proposalId}>Proposal</SelectItem>
              )}
              {all.length > 0 && (
                <>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Versions</SelectLabel>
                    {all.map((version) => (
                      <SelectItem key={version.id} value={version.id}>
                        {version.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </>
              )}
            </SelectContent>
          </Select>
          {exportVersion && source.kind !== 'proposal' && (
            <ExportButton
              architectureId={architectureId}
              versionId={exportVersion.id}
              label={exportVersion.label}
            />
          )}
        </div>
      </div>
      <TerraformModuleView architectureId={architectureId} source={source} className="flex-1" />
    </div>
  )
}

/** Whether the module on screen is the approved agent code, or the static render (and why). */
function CodeSourceHint({
  architectureId,
  source,
}: {
  architectureId: string
  source: TerraformSource
}) {
  const live = useQuery({ ...liveTerraformQuery(architectureId), enabled: source.kind === 'live' })
  const version = useQuery({
    ...terraformModuleQuery(architectureId, source.kind === 'version' ? source.versionId : ''),
    enabled: source.kind === 'version',
  })
  const module = source.kind === 'version' ? version.data : live.data
  if (!module) return null
  if (module.source === 'code') {
    return (
      <span className="text-2xs text-ink-3 font-mono" data-testid="terraform-code-source">
        Agent code {module.codeId}
      </span>
    )
  }
  if (module.codeStale) {
    return (
      <span className="text-2xs text-amber-fg" data-testid="terraform-code-source">
        Static render: the approved agent code is stale
      </span>
    )
  }
  return null
}

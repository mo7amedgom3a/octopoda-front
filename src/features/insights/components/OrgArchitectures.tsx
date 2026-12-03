import { useQuery } from '@tanstack/react-query'
import { Boxes } from 'lucide-react'

import { CostValue, RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback'
import { Page } from '@/components/layout'
import { StatusBadge } from '@/components/status'
import { projectsQuery } from '@/features/workspace'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { useSession } from '@/stores/session.store'

import { orgArchitecturesQuery, type OrgArchitectureFilters } from '../api/queries'
import { ENVIRONMENTS } from '../lib/present'
import { ArchName, CostStatusNote, SeverityChips } from './bits'

const ALL = '__all'

/** Every architecture in the org, with cost, findings, reviews and health in one table. */
export function OrgArchitectures({
  filters,
  onFilters,
}: {
  filters: OrgArchitectureFilters
  onFilters: (next: OrgArchitectureFilters) => void
}) {
  const org = useSession((s) => s.org?.slug ?? '')
  const list = useQuery({ ...orgArchitecturesQuery(org, filters), enabled: Boolean(org) })
  const projects = useQuery({ ...projectsQuery(org), enabled: Boolean(org) })
  const regions = [...new Set(list.data?.map((a) => a.region) ?? [])].sort()
  if (filters.region && !regions.includes(filters.region)) regions.push(filters.region)
  const set = (key: keyof OrgArchitectureFilters) => (value: string) =>
    onFilters({ ...filters, [key]: value === ALL ? undefined : value })
  const filtered = Boolean(filters.projectId || filters.environment || filters.region)

  return (
    <Page
      title="Architectures"
      description="Every architecture in this organization: what it costs, what was found, what is waiting."
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Project"
            value={filters.projectId}
            onChange={set('projectId')}
            options={(projects.data ?? [])
              .filter((p) => !p.archivedAt)
              .map((p) => ({ value: p.id, label: p.name }))}
          />
          <FilterSelect
            label="Environment"
            value={filters.environment}
            onChange={set('environment')}
            options={ENVIRONMENTS.map((e) => ({ value: e, label: e }))}
          />
          <FilterSelect
            label="Region"
            value={filters.region}
            onChange={set('region')}
            options={regions.map((r) => ({ value: r, label: r }))}
          />
          {filtered && (
            <Button variant="ghost" size="sm" onClick={() => onFilters({})}>
              Clear
            </Button>
          )}
        </div>
      }
    >
      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <ListSkeleton rows={8} />
      ) : list.data.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title={filtered ? 'No architectures match' : 'No architectures yet'}
          description={
            filtered ? 'Try another filter.' : 'Create one from a project page to see it here.'
          }
          className="rounded-lg border border-dashed py-16"
        />
      ) : (
        <div className="bg-surface overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Architecture</TableHead>
                <TableHead>Where</TableHead>
                <TableHead>Latest version</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Findings</TableHead>
                <TableHead className="text-right">Proposals</TableHead>
                <TableHead>Sync</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="max-w-56">
                    <ArchName id={a.id} name={a.name} projectName={a.projectName} />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Badge variant="outline" className="font-mono">
                        {a.region}
                      </Badge>
                      <Badge variant="outline">{a.environment}</Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {a.latestVersion ? (
                      <span className="flex flex-col">
                        <span className="tabular font-medium">v{a.latestVersion.seq}</span>
                        <span className="text-2xs text-ink-3">
                          <RelativeTime value={a.latestVersion.createdAt} />
                        </span>
                      </span>
                    ) : (
                      <span className="text-ink-4">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {a.monthlyCents != null ? (
                      <CostValue cents={a.monthlyCents} currency={a.currency} className="text-sm" />
                    ) : (
                      <CostStatusNote status={a.costStatus} />
                    )}
                  </TableCell>
                  <TableCell>
                    <SeverityChips findings={a.findings} scanned={Boolean(a.lastScanAt)} />
                  </TableCell>
                  <TableCell className="tabular text-right">
                    {a.openProposals || <span className="text-ink-4">0</span>}
                  </TableCell>
                  <TableCell>
                    {a.syncStatus ? (
                      <StatusBadge kind="sync" value={a.syncStatus} />
                    ) : (
                      <span className="text-ink-4">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Page>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string | undefined
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <Select value={value ?? ALL} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label} className="min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All {label.toLowerCase()}s</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

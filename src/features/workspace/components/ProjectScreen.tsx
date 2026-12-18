import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Archive, ArchiveRestore, Network, Plus, SquareTerminal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import { EmptyState, errorMessage, PageStates } from '@/components/feedback'
import { Page } from '@/components/layout'
import { RoleGate, StatusBadge } from '@/components/status'
import type { ArchitectureOut, Environment } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { DropdownMenuItem } from '@/shared/ui/dropdown-menu'
import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import { useCreateArchitecture, useUpdateArchitecture } from '../api/mutations'
import { architecturesQuery, projectQuery, syncHealthQuery } from '../api/queries'
import { NameDialog } from './NameDialog'
import { RowMenu } from './RowMenu'

/** Regions the backend prices (octopoda-backend app/core/config.py cost_pricing_regions). */
const REGIONS = [
  'me-central-1',
  'us-east-1',
  'us-west-2',
  'eu-west-1',
  'eu-central-1',
  'ap-southeast-1',
  'ap-northeast-1',
]
const ENVIRONMENTS: Environment[] = ['prod', 'staging', 'dev', 'other']

/**
 * Project page: its architectures and sync health (FE-01). Cost and findings come in through slots
 * (the insights feature owns them): `summary` above the list, `rowStats` inside each row.
 */
export function ProjectScreen({
  projectId,
  summary,
  rowStats,
}: {
  projectId: string
  summary?: ReactNode
  rowStats?: (architectureId: string) => ReactNode
}) {
  const project = useQuery(projectQuery(projectId))
  const architectures = useQuery(architecturesQuery(projectId))
  const health = useQuery({ ...syncHealthQuery(projectId), retry: false })
  const create = useCreateArchitecture(projectId)
  const update = useUpdateArchitecture(projectId)
  const canManage = usePermission('manage-project')
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [region, setRegion] = useState(REGIONS[0]!)
  const [environment, setEnvironment] = useState<Environment>('prod')

  const archived = Boolean(project.data?.archivedAt)
  const setArchived = (a: ArchitectureOut, value: boolean) =>
    update.mutate(
      { architectureId: a.id, body: { archived: value } },
      {
        onSuccess: () => toast.success(value ? `Archived ${a.name}` : `Restored ${a.name}`),
        onError: (e) => toast.error(errorMessage(e)),
      },
    )

  return (
    <PageStates query={project} what="this project">
      {(p) => (
        <Page
          title={
            <span className="flex items-center gap-2">
              {p.name}
              {archived && <Badge variant="secondary">Archived</Badge>}
            </span>
          }
          description={
            <span className="flex items-center gap-2">
              <Link to="/projects" className="hover:text-ink">
                Projects
              </Link>
              {health.data && (
                <span aria-label="Sync health">
                  <StatusBadge kind="sync" value={health.data.status} />
                </span>
              )}
            </span>
          }
          actions={
            <span className="flex items-center gap-2">
              <Button variant="outline" asChild>
                <Link to="/projects/$projectId/workspaces" params={{ projectId }}>
                  <SquareTerminal /> Workspaces
                </Link>
              </Button>
              {!archived && (
                <RoleGate action="manage-project">
                  <Button onClick={() => setCreating(true)}>
                    <Plus /> New architecture
                  </Button>
                </RoleGate>
              )}
            </span>
          }
        >
          {summary && <div className="mb-6">{summary}</div>}
          <PageStates
            query={architectures}
            isEmpty={(as) => as.length === 0}
            empty={
              <EmptyState
                icon={Network}
                title="No architectures yet"
                description="Create one to start designing on the canvas, or import a Terraform plan."
                action={
                  canManage && !archived ? (
                    <Button variant="outline" onClick={() => setCreating(true)}>
                      New architecture
                    </Button>
                  ) : undefined
                }
              />
            }
          >
            {(as) => (
              <ul className="bg-surface divide-y rounded-lg border">
                {as.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                    <Link
                      to="/architectures/$architectureId"
                      params={{ architectureId: a.id }}
                      className="min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{a.name}</span>
                        {a.archivedAt && <Badge variant="secondary">Archived</Badge>}
                      </div>
                      {a.description && (
                        <p className="text-ink-3 truncate text-sm">{a.description}</p>
                      )}
                    </Link>
                    {rowStats?.(a.id)}
                    <Badge variant="outline" className="font-mono">
                      {a.provider} · {a.region}
                    </Badge>
                    <Badge variant="secondary">{a.environment}</Badge>
                    <RelativeTime
                      value={a.createdAt}
                      className="text-ink-3 w-24 text-right text-xs"
                    />
                    {canManage && !archived && (
                      <RowMenu label={`Actions for ${a.name}`}>
                        {a.archivedAt ? (
                          <DropdownMenuItem onSelect={() => setArchived(a, false)}>
                            <ArchiveRestore /> Restore
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => setArchived(a, true)}>
                            <Archive /> Archive
                          </DropdownMenuItem>
                        )}
                      </RowMenu>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </PageStates>

          <NameDialog
            open={creating}
            onOpenChange={setCreating}
            title="New architecture"
            description="The region can't be changed after creation."
            submitLabel="Create architecture"
            extra={
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Region</Label>
                  <Select value={region} onValueChange={setRegion}>
                    <SelectTrigger className="w-full font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REGIONS.map((r) => (
                        <SelectItem key={r} value={r} className="font-mono">
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Environment</Label>
                  <Select
                    value={environment}
                    onValueChange={(v) => setEnvironment(v as Environment)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ENVIRONMENTS.map((e) => (
                        <SelectItem key={e} value={e}>
                          {e}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            }
            onSubmit={async (name) => {
              const arc = await create.mutateAsync({ name, region, environment, provider: 'aws' })
              await navigate({
                to: '/architectures/$architectureId',
                params: { architectureId: arc.id },
              })
            }}
          />
        </Page>
      )}
    </PageStates>
  )
}

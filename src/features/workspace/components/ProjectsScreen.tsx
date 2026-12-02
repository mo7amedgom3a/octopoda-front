import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Archive, ArchiveRestore, FolderKanban, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import { EmptyState, errorMessage, PageStates } from '@/components/feedback'
import { Page } from '@/components/layout'
import { RoleGate } from '@/components/status'
import type { ProjectOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { DropdownMenuItem } from '@/shared/ui/dropdown-menu'
import { Label } from '@/shared/ui/label'
import { Switch } from '@/shared/ui/switch'
import { useSession } from '@/stores/session.store'

import { useCreateProject, useUpdateProject } from '../api/mutations'
import { projectsQuery } from '../api/queries'
import { NameDialog } from './NameDialog'
import { RowMenu } from './RowMenu'

/** Workspace home: the org's projects (FE-01). */
export function ProjectsScreen() {
  const org = useSession((s) => s.org)!
  const query = useQuery(projectsQuery(org.slug))
  const create = useCreateProject(org.slug)
  const update = useUpdateProject(org.slug)
  const canManage = usePermission('manage-project')
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<ProjectOut | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const navigate = useNavigate()

  const setArchived = (p: ProjectOut, archived: boolean) =>
    update.mutate(
      { projectId: p.id, body: { archived } },
      {
        onSuccess: () => toast.success(archived ? `Archived ${p.name}` : `Restored ${p.name}`),
        onError: (e) => toast.error(errorMessage(e)),
      },
    )

  const newButton = (
    <RoleGate action="manage-project">
      <Button onClick={() => setCreating(true)}>
        <Plus /> New project
      </Button>
    </RoleGate>
  )

  return (
    <Page
      title="Projects"
      description={org.name}
      actions={newButton}
      toolbar={
        <div className="ml-auto flex items-center gap-2">
          <Switch id="show-archived" checked={showArchived} onCheckedChange={setShowArchived} />
          <Label htmlFor="show-archived" className="text-ink-3">
            Show archived
          </Label>
        </div>
      }
    >
      <PageStates
        query={query}
        what="these projects"
        isEmpty={(ps) => ps.length === 0}
        empty={
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description="A project groups the architectures of one product or team."
            action={
              canManage ? (
                <Button variant="outline" onClick={() => setCreating(true)}>
                  New project
                </Button>
              ) : undefined
            }
          />
        }
      >
        {(projects) => {
          const shown = projects.filter((p) => showArchived || !p.archivedAt)
          return (
            <ul className="bg-surface divide-y rounded-lg border">
              {shown.map((p) => (
                <li key={p.id} className="group flex items-center gap-3 px-4 py-3">
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: p.id }}
                    className="min-w-0 flex-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{p.name}</span>
                      {p.archivedAt && <Badge variant="secondary">Archived</Badge>}
                    </div>
                    {p.description && (
                      <p className="text-ink-3 truncate text-sm">{p.description}</p>
                    )}
                  </Link>
                  <span className="text-ink-4 font-mono text-xs">{p.slug}</span>
                  <RelativeTime
                    value={p.createdAt}
                    className="text-ink-3 w-24 text-right text-xs"
                  />
                  {canManage && (
                    <RowMenu label={`Actions for ${p.name}`}>
                      {p.archivedAt ? (
                        <DropdownMenuItem onSelect={() => setArchived(p, false)}>
                          <ArchiveRestore /> Restore
                        </DropdownMenuItem>
                      ) : (
                        <>
                          <DropdownMenuItem onSelect={() => setRenaming(p)}>
                            <Pencil /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setArchived(p, true)}>
                            <Archive /> Archive
                          </DropdownMenuItem>
                        </>
                      )}
                    </RowMenu>
                  )}
                </li>
              ))}
              {shown.length === 0 && (
                <li className="text-ink-3 px-4 py-6 text-center">All projects are archived.</li>
              )}
            </ul>
          )
        }}
      </PageStates>

      <NameDialog
        open={creating}
        onOpenChange={setCreating}
        title="New project"
        submitLabel="Create project"
        onSubmit={async (name) => {
          const project = await create.mutateAsync({ name })
          await navigate({ to: '/projects/$projectId', params: { projectId: project.id } })
        }}
      />
      <NameDialog
        open={renaming !== null}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Rename project"
        submitLabel="Save"
        initialName={renaming?.name}
        onSubmit={(name) => update.mutateAsync({ projectId: renaming!.id, body: { name } })}
      />
    </Page>
  )
}

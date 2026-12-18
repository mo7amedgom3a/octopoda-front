import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Play, Plus, Square, SquareTerminal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  ListSkeleton,
  errorMessage,
} from '@/components/feedback'
import { Page } from '@/components/layout'
import { TerminalPanel, ticketFor } from '@/features/terminal'
import { architecturesQuery } from '@/features/workspace'
import type { WorkspaceOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { useCreateWorkspace, useSandboxAction, type SandboxAction } from '../api/mutations'
import { projectWorkspacesQuery } from '../api/queries'
import { useNow } from '../hooks/useSandbox'
import { PHASE_LABEL, phaseOf, timeLeft, type SandboxPhase } from '../lib/sandbox'

const PHASE_TONE: Record<SandboxPhase, string> = {
  none: 'bg-sunken text-ink-3',
  starting: 'bg-sunken text-ink-2',
  ready: 'bg-diff-added-bg text-diff-added-fg',
  stopping: 'bg-sunken text-ink-2',
  stopped: 'bg-sunken text-ink-3',
  ending: 'bg-sunken text-ink-3',
  failed: 'bg-diff-removed-bg text-diff-removed-fg',
}

/** M-FE-14: the project's sandbox workspaces, with a shell into any that is ready. */
export function WorkspacesScreen({ projectId }: { projectId: string }) {
  const workspaces = useQuery(projectWorkspacesQuery(projectId))
  const architectures = useQuery(architecturesQuery(projectId))
  const create = useCreateWorkspace(projectId)
  const action = useSandboxAction(null, projectId)
  const canUse = usePermission('workspace')
  const now = useNow()
  const [deleting, setDeleting] = useState<WorkspaceOut | null>(null)
  const [shell, setShell] = useState<WorkspaceOut | null>(null)
  const names = new Map((architectures.data ?? []).map((arc) => [arc.id, arc.name]))

  const act = (workspace: WorkspaceOut, kind: SandboxAction) =>
    action.mutate(
      { workspaceId: workspace.id, action: kind },
      { onError: (error) => toast.error(errorMessage(error)) },
    )

  return (
    <Page
      title="Workspaces"
      description={
        <span className="flex items-center gap-2">
          <Link to="/projects/$projectId" params={{ projectId }} className="hover:text-ink">
            Project
          </Link>
          <span>
            · sandboxes with OpenTofu, Checkov and TFLint; each one deletes itself when it expires.
          </span>
        </span>
      }
      actions={
        canUse && (
          <Button
            onClick={() =>
              create.mutate(undefined, {
                onSuccess: () => toast.success('Workspace starting.'),
                onError: (error) => toast.error(errorMessage(error)),
              })
            }
            disabled={create.isPending}
          >
            <Plus /> New workspace
          </Button>
        )
      }
    >
      {workspaces.isPending ? (
        <ListSkeleton rows={4} />
      ) : workspaces.error ? (
        <ErrorState error={workspaces.error} onRetry={() => void workspaces.refetch()} />
      ) : workspaces.data.length === 0 ? (
        <EmptyState
          icon={SquareTerminal}
          title="No workspaces"
          description="Start one here, or open a sandbox from an architecture's Terminal page."
        />
      ) : (
        <ul className="bg-surface divide-y rounded-lg border" data-testid="workspaces">
          {workspaces.data.map((workspace) => {
            const phase = phaseOf(workspace)
            const arcName = workspace.architectureId ? names.get(workspace.architectureId) : null
            return (
              <li
                key={workspace.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm"
                data-testid="workspace-row"
              >
                <span
                  className={cn(
                    'text-2xs rounded-full px-1.5 py-0.5 font-medium',
                    PHASE_TONE[phase],
                  )}
                >
                  {PHASE_LABEL[phase]}
                </span>
                <span className="font-mono text-xs">{workspace.image}</span>
                <span className="text-ink-3 text-xs">{workspace.profile}</span>
                {workspace.architectureId && (
                  <Link
                    to="/architectures/$architectureId/terminal"
                    params={{ architectureId: workspace.architectureId }}
                    className="text-accent text-xs underline-offset-2 hover:underline"
                  >
                    {arcName ?? 'architecture'}
                  </Link>
                )}
                {workspace.error && (
                  <span className="text-diff-removed-fg text-xs">{workspace.error.message}</span>
                )}
                <span className="text-ink-3 ml-auto text-xs">
                  {phase === 'ready' || phase === 'stopped' ? (
                    timeLeft(workspace.expiresAt, now)
                  ) : (
                    <RelativeTime value={workspace.createdAt} />
                  )}
                </span>
                {canUse && (
                  <span className="flex items-center gap-1">
                    {phase === 'ready' && (
                      <>
                        <Button size="xs" variant="outline" onClick={() => setShell(workspace)}>
                          <SquareTerminal /> Shell
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => act(workspace, 'stop')}>
                          <Square /> Stop
                        </Button>
                      </>
                    )}
                    {phase === 'stopped' && (
                      <Button size="xs" variant="ghost" onClick={() => act(workspace, 'start')}>
                        <Play /> Start
                      </Button>
                    )}
                    {phase !== 'ending' && (
                      <Button
                        size="xs"
                        variant="ghost"
                        aria-label="Delete workspace"
                        onClick={() => setDeleting(workspace)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this workspace?"
        description="Its sandbox and every file in it are removed. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleting) act(deleting, 'delete')
          setDeleting(null)
        }}
      />

      <Sheet open={shell !== null} onOpenChange={(open) => !open && setShell(null)}>
        <SheetContent side="bottom" className="h-[70vh]">
          <SheetHeader>
            <SheetTitle>Workspace shell</SheetTitle>
            <SheetDescription className="font-mono text-xs">{shell?.id}</SheetDescription>
          </SheetHeader>
          {shell && (
            <TerminalPanel
              mode="interactive"
              title="Shell"
              testId="workspace-terminal"
              className="min-h-0 flex-1"
              getTicket={() =>
                ticketFor({ kind: 'shell', workspaceId: shell.id, session: 'workspace' })
              }
            />
          )}
        </SheetContent>
      </Sheet>
    </Page>
  )
}

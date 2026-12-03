import { useQuery } from '@tanstack/react-query'
import {
  Box,
  FileDown,
  Loader2,
  MoreHorizontal,
  Play,
  Plus,
  Square,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { architectureQuery } from '@/features/architecture-canvas'
import { useVersions } from '@/features/evidence'
import { proposalsQuery } from '@/features/proposals'
import { sendToTerminal, useArcTabs, useTerminalDock } from '@/features/terminal'
import { isApiError } from '@/shared/api/errors'
import type { WorkspaceOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import {
  useLoadTerraform,
  useSandboxAction,
  useStartSandbox,
  type LoadSource,
  type SandboxAction,
} from '../api/mutations'
import { sandboxQuery } from '../api/queries'
import { openShell, useNow } from '../hooks/useSandbox'
import { PHASE_LABEL, phaseOf, shellTabs, timeLeft, type SandboxPhase } from '../lib/sandbox'

function failure(error: unknown, fallback: string) {
  toast.error(isApiError(error) ? error.message : fallback)
}

/** Start a sandbox (the dock's empty state and the tab bar when there is none). */
export function StartSandbox({ arcId, compact = false }: { arcId: string; compact?: boolean }) {
  const allowed = usePermission('scan')
  const arc = useQuery(architectureQuery(arcId))
  const sandbox = useQuery(sandboxQuery(arcId))
  const start = useStartSandbox(arcId, arc.data?.projectId)
  if (!allowed) {
    return compact ? null : (
      <p className="text-ink-3 text-xs">Sandboxes need the engineer role or above.</p>
    )
  }
  const phase = phaseOf(sandbox.data)
  if (phase === 'starting') return <Starting compact={compact} />
  if (phase !== 'none' && phase !== 'failed') return null
  const button = (
    <Button
      size={compact ? 'xs' : 'sm'}
      variant={compact ? 'outline' : 'default'}
      disabled={!arc.data || start.isPending}
      onClick={() =>
        start.mutate(undefined, { onError: (e) => failure(e, 'The sandbox could not start.') })
      }
    >
      {start.isPending ? <Loader2 className="animate-spin" /> : <Box />}
      Start a sandbox
    </Button>
  )
  if (compact) return button
  return (
    <div className="flex max-w-sm flex-col items-center gap-2 text-center">
      {button}
      <p className="text-ink-3 text-xs">
        A private Linux shell with OpenTofu, Checkov and TFLint. Load this architecture&apos;s
        Terraform into it. No cloud credentials; it is deleted after 60 minutes.
      </p>
    </div>
  )
}

function Starting({ compact }: { compact: boolean }) {
  return (
    <span
      className={cn('text-ink-3 flex items-center gap-1.5', compact ? 'text-xs' : 'text-sm')}
      role="status"
    >
      <Loader2 className="size-3.5 animate-spin" aria-hidden />
      Starting the sandbox…
    </span>
  )
}

const DOT: Record<SandboxPhase, string> = {
  none: 'bg-ink-4',
  starting: 'bg-ink-4 animate-pulse',
  ready: 'bg-diff-added',
  stopping: 'bg-ink-4 animate-pulse',
  stopped: 'bg-ink-4',
  ending: 'bg-ink-4 animate-pulse',
  failed: 'bg-diff-removed',
}

/** Tab-bar controls: sandbox status, new shell, Load Terraform, and stop/start/delete. */
export function SandboxControls({ arcId }: { arcId: string }) {
  const allowed = usePermission('scan')
  const sandbox = useQuery(sandboxQuery(arcId))
  const action = useSandboxAction(arcId)
  const now = useNow()
  const tabs = useArcTabs(arcId)
  const workspace = sandbox.data
  if (!allowed || sandbox.isPending) return null
  // With no tabs the dock's empty state already offers the start button.
  if (!workspace) return tabs.length > 0 ? <StartSandbox arcId={arcId} compact /> : null

  const phase = phaseOf(workspace)
  const run = (verb: SandboxAction, done: string) =>
    action.mutate(
      { workspaceId: workspace.id, action: verb },
      {
        onSuccess: () => toast.success(done),
        onError: (e) => failure(e, 'The sandbox did not respond.'),
      },
    )

  return (
    <div
      className="flex shrink-0 items-center gap-1"
      data-testid="sandbox-controls"
      data-phase={phase}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="text-ink-3 flex items-center gap-1.5 px-1 text-xs" role="status">
            <span className={cn('size-1.5 rounded-full', DOT[phase])} aria-hidden />
            <span className="text-ink-2">Sandbox</span>
            <span>
              {phase === 'ready' ? timeLeft(workspace.expiresAt, now) : PHASE_LABEL[phase]}
            </span>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {phase === 'failed'
            ? (workspace.error?.message ?? 'The sandbox failed.')
            : `OpenTofu workbench · ${workspace.profile} · deleted when its time runs out`}
        </TooltipContent>
      </Tooltip>
      {phase === 'ready' && (
        <>
          <IconAction
            icon={Plus}
            label="New shell"
            onClick={() => openShell(arcId, workspace.id)}
          />
          <LoadTerraformMenu arcId={arcId} workspace={workspace} />
        </>
      )}
      {phase === 'stopped' && (
        <Button
          size="xs"
          variant="outline"
          onClick={() => run('start', 'Starting the sandbox again.')}
        >
          <Play /> Start
        </Button>
      )}
      {phase === 'failed' && <StartSandbox arcId={arcId} compact />}
      {phase !== 'ending' && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label="Sandbox actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {phase === 'ready' && (
              <DropdownMenuItem
                onSelect={() => run('stop', 'Stopping the sandbox. Files are kept.')}
              >
                <Square /> Stop (keep files)
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                if (window.confirm('Delete this sandbox? Its shells and files are destroyed.')) {
                  run('delete', 'Deleting the sandbox.')
                }
              }}
            >
              <Trash2 /> Delete sandbox
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

function IconAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick}>
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Load Terraform: the current design, a saved version, or an open proposal's result. */
function LoadTerraformMenu({ arcId, workspace }: { arcId: string; workspace: WorkspaceOut }) {
  const versions = useVersions(arcId)
  const proposals = useQuery(proposalsQuery(arcId))
  const load = useLoadTerraform(arcId)
  const tabs = useArcTabs(arcId)
  const activeId = useTerminalDock((s) => s.active[arcId] ?? null)
  const open = (proposals.data ?? []).filter((p) => p.status === 'open').slice(0, 5)

  function pick(source: LoadSource, what: string) {
    load.mutate(
      { workspaceId: workspace.id, source },
      {
        onSuccess: (written) => {
          toast.success(`Copied ${what} to ${written.path} (${written.files} files).`)
          // Move the shell there: the active shell if it is this sandbox's, else its first one.
          const shells = shellTabs(tabs, workspace.id)
          const target = shells.find((tab) => tab.id === activeId) ?? shells[0]
          if (target) sendToTerminal(target.id, `cd ${written.path} && ls\r`)
        },
        onError: (e) => failure(e, 'The Terraform could not be copied.'),
      },
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="xs" variant="outline" disabled={load.isPending}>
          {load.isPending ? <Loader2 className="animate-spin" /> : <FileDown />}
          Load Terraform
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
        <DropdownMenuItem onSelect={() => pick({}, 'the current design')}>
          <div className="flex flex-col">
            <span>Current design</span>
            <span className="text-2xs text-ink-3">The graph as it is now</span>
          </div>
        </DropdownMenuItem>
        {(versions.data?.length ?? 0) > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-2xs text-ink-3 uppercase">
              Versions
            </DropdownMenuLabel>
            {versions.data!.slice(0, 8).map((version) => (
              <DropdownMenuItem
                key={version.id}
                onSelect={() => pick({ version: version.id }, `version ${version.seq}`)}
              >
                <span className="tabular text-ink-3 w-8 shrink-0 font-mono">v{version.seq}</span>
                <span className="text-ink-2 truncate">
                  {version.message ||
                    (version.label !== `v${version.seq}` ? version.label : 'Saved version')}
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        {open.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-2xs text-ink-3 uppercase">
              Open proposals
            </DropdownMenuLabel>
            {open.map((proposal) => (
              <DropdownMenuItem
                key={proposal.id}
                onSelect={() => pick({ proposal: proposal.id }, `“${proposal.title}”`)}
              >
                <span className="truncate">{proposal.title}</span>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

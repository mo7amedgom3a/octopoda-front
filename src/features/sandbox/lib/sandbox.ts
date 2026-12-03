import type { DockTab } from '@/features/terminal'
import type { WorkspaceOut } from '@/shared/api/sdk'

/** The gateway allows four shells per sandbox. */
export const MAX_SHELLS = 4

/** Statuses that change on their own: poll while in one. */
export const TRANSITIONAL = new Set(['pending', 'provisioning', 'stopping', 'deleting'])

export type SandboxPhase =
  'none' | 'starting' | 'ready' | 'stopping' | 'stopped' | 'ending' | 'failed'

export function phaseOf(workspace: Pick<WorkspaceOut, 'status'> | null | undefined): SandboxPhase {
  switch (workspace?.status) {
    case undefined:
      return 'none'
    case 'pending':
    case 'provisioning':
      return 'starting'
    case 'ready':
      return 'ready'
    case 'stopping':
      return 'stopping'
    case 'stopped':
      return 'stopped'
    case 'deleting':
    case 'deleted':
      return 'ending'
    default:
      return 'failed'
  }
}

export const PHASE_LABEL: Record<SandboxPhase, string> = {
  none: 'No sandbox',
  starting: 'Starting…',
  ready: 'Ready',
  stopping: 'Stopping…',
  stopped: 'Stopped',
  ending: 'Deleting…',
  failed: 'Failed',
}

/** "52 min left", "1 h 5 min left", or "expiring" in the last minute. */
export function timeLeft(expiresAt: string, now: number): string {
  const minutes = Math.floor((new Date(expiresAt).getTime() - now) / 60_000)
  if (minutes < 1) return 'expiring'
  if (minutes < 60) return `${minutes} min left`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min left` : `${hours} h left`
}

/** Shell tabs open for this sandbox, oldest first. */
export function shellTabs(tabs: DockTab[], workspaceId: string): DockTab[] {
  return tabs.filter((tab) => tab.source.kind === 'shell' && tab.source.workspaceId === workspaceId)
}

/** The next free shell number (1–4), or null when the sandbox has all four. */
export function nextShellSession(tabs: DockTab[], workspaceId: string): string | null {
  const used = new Set(
    shellTabs(tabs, workspaceId).map((tab) =>
      tab.source.kind === 'shell' ? tab.source.session : '',
    ),
  )
  for (let n = 1; n <= MAX_SHELLS; n++) if (!used.has(String(n))) return String(n)
  return null
}

export interface QuickCommand {
  label: string
  command: string
  hint: string
}

/** One click types the command into the shell (visible and repeatable), then Enter. */
export const QUICK_COMMANDS: QuickCommand[] = [
  {
    label: 'init',
    command: 'tofu init -backend=false',
    hint: 'Install providers from the offline mirror',
  },
  { label: 'validate', command: 'tofu validate', hint: 'Check the configuration is valid' },
  {
    label: 'fmt',
    command: 'tofu fmt -check -recursive -diff',
    hint: 'Show formatting differences',
  },
  { label: 'checkov', command: 'checkov -d . --compact --quiet', hint: 'Security checks' },
  { label: 'tflint', command: 'tflint', hint: 'Lint with the AWS ruleset' },
  { label: 'ls', command: 'ls -la', hint: 'List files here' },
]

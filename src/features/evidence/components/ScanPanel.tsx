import {
  AlertTriangle,
  CircleCheck,
  Download,
  Loader2,
  PanelBottomOpen,
  RefreshCw,
  SquareTerminal,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import { JobProgress } from '@/components/feedback'
import { Button } from '@/shared/ui/button'
import { Switch } from '@/shared/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import type { RunOut } from '@/shared/api/sdk'
import { isApiError } from '@/shared/api/errors'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { useUiPrefs } from '@/stores/ui-prefs.store'
import {
  SCAN_LOG,
  scanLog,
  scanTabTitle,
  tabIdFor,
  TerminalPanel,
  ticketFor,
  useTerminalDock,
} from '@/features/terminal'

import { useScanPolicy } from '../api/hooks'
import { useSetScanPolicy } from '../api/mutations'
import { downloadArtifact } from '../lib/download'
import {
  durationLabel,
  failingStep,
  isRunTerminal,
  runLabel,
  runSummaryLine,
  sizeLabel,
  toJobSteps,
} from '../lib/presentation'

function RunIcon({ status }: { status: string }) {
  if (status === 'passed') return <CircleCheck className="text-diff-added size-4" aria-hidden />
  if (isRunTerminal(status))
    return <AlertTriangle className="text-diff-removed size-4" aria-hidden />
  return <Loader2 className="text-ink-3 size-4 animate-spin" aria-hidden />
}

/** The scan that produced this evidence: live steps, the outcome, and the raw artifacts. */
export function ScanPanel({
  run,
  onRefresh,
  refreshing,
}: {
  run: RunOut
  onRefresh: () => void
  refreshing: boolean
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const duration = durationLabel(run.startedAt, run.finishedAt)
  const artifacts = run.artifacts ?? []
  const failure = failingStep(run.steps)
  const canShell = usePermission('scan')
  const [shellOpen, setShellOpen] = useState(false)
  // The inline panel keeps its mode for its lifetime: a stream that started live stays a stream
  // (and falls back to the saved output when the sandbox closes).
  const [followed, setFollowed] = useState(false)
  const live = run.status === 'running'
  const source = { kind: 'scan' as const, runId: run.id }
  const tabId = tabIdFor(source)
  const inDock = useTerminalDock((st) => st.tabs.some((tab) => tab.id === tabId))
  const openTab = useTerminalDock((st) => st.openTab)
  const saved = artifacts.some((artifact) => artifact.name === SCAN_LOG)
  const title = scanTabTitle(run.id)

  // Move the shell to the dock: one connection, kept open while the person changes pages.
  function popOut() {
    openTab({ arcId: run.architectureId, title, source })
    setShellOpen(false)
  }

  function showInDock() {
    useTerminalDock.getState().setActive(run.architectureId, tabId)
    useUiPrefs.getState().setTerminalDockOpen(true)
  }

  // Follow a live scan here unless the dock already streams it; the shell stays open after the
  // scan so it can be inspected.
  useEffect(() => {
    if (live && canShell && !inDock) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- open the panel on the run transition
      setShellOpen(true)
      setFollowed(true)
    }
  }, [live, canShell, inDock])

  const getTicket = useCallback(() => ticketFor({ kind: 'scan', runId: run.id }), [run.id])
  const getReplay = useCallback(() => scanLog(run.id), [run.id])
  const streaming = live || followed
  const showBlock = canShell && (live || shellOpen || saved)

  async function download(name: string) {
    setBusy(name)
    try {
      await downloadArtifact(run.id, name)
    } catch (error) {
      toast.error(isApiError(error) ? error.message : 'The artifact could not be downloaded.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="bg-surface space-y-2 rounded-lg border p-3" data-testid="scan-panel">
      <div className="flex flex-wrap items-center gap-2">
        <RunIcon status={run.status} />
        <span className="text-sm font-medium">{runSummaryLine(run)}</span>
        <span className="text-2xs text-ink-4 flex items-center gap-2">
          {run.finishedAt && (
            <>
              <RelativeTime value={run.finishedAt} />
              {duration && <span>· {duration}</span>}
            </>
          )}
          {run.trigger === 'auto' && <span>· automatic</span>}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          className="ml-auto"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh the scan"
          title="Refresh"
        >
          <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} />
        </Button>
      </div>
      <JobProgress label={runLabel(run.status)} status={run.status} steps={toJobSteps(run.steps)} />
      {showBlock && (
        <div className="space-y-1.5" data-testid="scan-terminal-block">
          <div className="text-2xs text-ink-3 flex flex-wrap items-center gap-2">
            <span className="text-ink-2 font-medium">
              {streaming ? 'Sandbox shell' : 'Sandbox output'}
            </span>
            {inDock && !shellOpen ? (
              <span>{live ? 'streaming in the terminal' : 'open in the terminal'}</span>
            ) : (
              !shellOpen && <span>{streaming ? 'hidden' : 'saved when the scan finished'}</span>
            )}
            <div className="ml-auto flex items-center gap-0.5">
              {inDock && !shellOpen && (
                <Button variant="ghost" size="xs" onClick={showInDock}>
                  <PanelBottomOpen className="size-3" />
                  Show
                </Button>
              )}
              {!(inDock && !shellOpen) && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShellOpen((open) => !open)}
                  aria-label={
                    shellOpen
                      ? 'Close the sandbox shell'
                      : streaming
                        ? 'Open the sandbox shell'
                        : 'Show the saved output'
                  }
                  aria-expanded={shellOpen}
                  title={
                    shellOpen ? 'Close' : streaming ? 'Open the shell' : 'Show the saved output'
                  }
                >
                  <SquareTerminal className="size-3" />
                </Button>
              )}
            </div>
          </div>
          {shellOpen && (
            <TerminalPanel
              mode={streaming ? 'stream' : 'replay'}
              getTicket={getTicket}
              getReplay={getReplay}
              title={title}
              ariaLabel={streaming ? 'Live scan sandbox terminal' : 'Saved scan output'}
              testId="scan-terminal"
              className="h-64"
              onPopOut={popOut}
            />
          )}
        </div>
      )}
      {failure ? (
        <p className="text-diff-removed-fg text-xs" role="alert">
          <span className="font-mono">{failure.name}</span>: {failure.message}
        </p>
      ) : (
        run.error != null && (
          <p className="text-diff-removed-fg text-xs" role="alert">
            {String((run.error as { message?: string }).message ?? 'The scan failed.')}
          </p>
        )
      )}
      {artifacts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-2xs text-ink-4 tracking-wide uppercase">Artifacts</span>
          {artifacts.map((artifact) => (
            <Button
              key={artifact.name}
              variant="outline"
              size="xs"
              disabled={busy === artifact.name}
              onClick={() => void download(artifact.name)}
            >
              <Download className="size-3" />
              {artifact.name}
              {artifact.sizeBytes != null && (
                <span className="text-ink-4">{sizeLabel(artifact.sizeBytes)}</span>
              )}
            </Button>
          ))}
        </div>
      )}
    </section>
  )
}

/** Project-level auto-scan policy (admin). Quiet period comes from the API. */
export function ScanPolicyRow({ projectId }: { projectId: string | undefined }) {
  const policy = useScanPolicy(projectId)
  const update = useSetScanPolicy(projectId)
  const canManage = usePermission('scan-policy')
  const enabled = policy.data?.autoScan ?? false

  function toggle(next: boolean) {
    update.mutate(next, {
      onSuccess: () => toast(next ? 'Auto-scan on' : 'Auto-scan off'),
      onError: (error) =>
        toast.error(isApiError(error) ? error.message : 'The policy was not saved.'),
    })
  }

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2">
      <Switch
        id="auto-scan"
        checked={enabled}
        onCheckedChange={toggle}
        disabled={!canManage || update.isPending || policy.isPending}
        aria-label="Scan each new version automatically"
      />
      <div className="min-w-0">
        <label htmlFor="auto-scan" className="text-sm font-medium">
          Scan each new version automatically
        </label>
        <p className="text-2xs text-ink-3">
          {policy.data
            ? `Runs once edits are quiet for ${policy.data.quietSeconds}s.${
                policy.data.updatedBy
                  ? ` Last set by ${policy.data.updatedBy}.`
                  : ' Off by default.'
              }`
            : 'Checks this project’s new versions after an edit settles.'}
        </p>
      </div>
      {!canManage && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="text-2xs text-ink-4 ml-auto">Needs the admin role</span>
          </TooltipTrigger>
          <TooltipContent>Only admins can change the project’s scan policy.</TooltipContent>
        </Tooltip>
      )}
    </section>
  )
}

import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { useTerminalDock } from '@/features/terminal'

import { sandboxQuery } from '../api/queries'
import { nextShellSession, shellTabs } from '../lib/sandbox'

/** Open another shell tab on the sandbox (up to four). */
export function openShell(arcId: string, workspaceId: string) {
  const dock = useTerminalDock.getState()
  const session = nextShellSession(
    dock.tabs.filter((tab) => tab.arcId === arcId),
    workspaceId,
  )
  if (!session) {
    toast.error('A sandbox has at most four shells. Close one first.')
    return
  }
  dock.openTab({
    arcId,
    title: `Shell ${session}`,
    source: { kind: 'shell', workspaceId, session },
  })
}

/**
 * Keeps dock shells in step with the sandbox: the first shell opens when a sandbox the person just
 * started becomes ready; shells close when it stops or goes away.
 */
export function useSandboxShells(arcId: string) {
  const { data: workspace } = useQuery(sandboxQuery(arcId))
  const status = workspace === undefined ? undefined : (workspace?.status ?? 'none')
  const previous = useRef<string | undefined>(undefined)

  useEffect(() => {
    const before = previous.current
    previous.current = status
    if (status === undefined) return
    const dock = useTerminalDock.getState()
    const arcTabs = dock.tabs.filter((tab) => tab.arcId === arcId)
    if (status === 'ready' && workspace) {
      // Only on a transition seen here: opening the page on a ready sandbox does not pop a shell.
      if (
        before !== undefined &&
        before !== 'ready' &&
        shellTabs(arcTabs, workspace.id).length === 0
      ) {
        openShell(arcId, workspace.id)
      }
      return
    }
    // Stopped, deleting, failed or gone: its shells are dead, close them.
    const stale = arcTabs.filter(
      (tab) =>
        tab.source.kind === 'shell' &&
        (!workspace || tab.source.workspaceId === workspace.id || status === 'none'),
    )
    if (stale.length > 0 && status !== 'pending' && status !== 'provisioning') {
      dock.closeTabs(stale.map((tab) => tab.id))
    }
  }, [arcId, status, workspace])
}

/** Re-render every `ms` (for the time-left chip). */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(timer)
  }, [ms])
  return now
}

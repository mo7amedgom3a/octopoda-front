import { useEffect } from 'react'
import { toast } from 'sonner'

import { usePermission } from '@/shared/auth/permissions'
import { onRealtime } from '@/services/realtime.service'
import { useUiPrefs } from '@/stores/ui-prefs.store'
import { scanTabTitle, tabIdFor, useTerminalDock } from '@/features/terminal'

/** The `job.progress` row a scan writes as it starts (render done, sandbox next). */
export function scanStartOf(event: {
  architectureId: string | null
  payload: Record<string, unknown>
}): string | null {
  const { runId, step } = event.payload
  if (typeof runId !== 'string' || !runId.startsWith('run_')) return null
  return step === 'render' ? runId : null
}

/**
 * A scan started anywhere in the architecture (a button, an auto-scan, a teammate) opens a Scan
 * tab in the dock that streams its sandbox shell. The page does not change: if the dock is
 * hidden, a toast offers to show it, and a tab someone is typing in keeps the focus.
 */
export function useFollowScans(architectureId: string) {
  const canShell = usePermission('scan')

  useEffect(() => {
    if (!canShell) return
    return onRealtime('job.progress', (event) => {
      if (event.architectureId && event.architectureId !== architectureId) return
      const runId = scanStartOf(event)
      if (!runId) return
      const dock = useTerminalDock.getState()
      const source = { kind: 'scan' as const, runId }
      if (dock.tabs.some((tab) => tab.id === tabIdFor(source))) return
      const open = useUiPrefs.getState().terminalDockOpen
      const busy = open && dock.tabs.some((tab) => tab.arcId === architectureId)
      dock.openTab(
        { arcId: architectureId, title: scanTabTitle(runId), source },
        { reveal: false, activate: !busy },
      )
      if (!open) {
        toast('Scan started', {
          description: 'Its sandbox shell is streaming in the terminal.',
          action: {
            label: 'Show',
            onClick: () => {
              useTerminalDock.getState().setActive(architectureId, tabIdFor(source))
              useUiPrefs.getState().setTerminalDockOpen(true)
            },
          },
        })
      }
    })
  }, [architectureId, canShell])
}

import { beforeEach, describe, expect, it } from 'vitest'

import {
  AUTO_CLOSE_MS,
  acceptsInput,
  checkTabTitle,
  logTailOf,
  clampDockHeight,
  expiredTabs,
  isFinished,
  logFileName,
  modeFor,
  nextActive,
  statusLabel,
  scanTabTitle,
  tabIdFor,
  toTerminalText,
  useTerminalDock,
  type DockTab,
} from '@/features/terminal'
import { useUiPrefs } from '@/stores/ui-prefs.store'
import { scanStartOf } from '@/features/evidence'

function tab(over: Partial<DockTab> & { id: string }): DockTab {
  return {
    arcId: 'arc_1',
    title: over.id,
    source: { kind: 'scan', runId: over.id },
    status: 'open',
    scan: 'running',
    pinned: false,
    finishedAt: null,
    ...over,
  }
}

describe('terminal modes', () => {
  it('takes input only where a person may type', () => {
    expect(acceptsInput('interactive', 'running')).toBe(true)
    expect(acceptsInput('stream', 'running')).toBe(false)
    expect(acceptsInput('stream', 'done')).toBe(true)
    expect(acceptsInput('view', 'done')).toBe(false)
    expect(acceptsInput('replay', 'done')).toBe(false)
  })

  it('says what the terminal is doing', () => {
    expect(statusLabel('stream', 'open', 'running')).toMatch(/read-only until it finishes/)
    expect(statusLabel('stream', 'open', 'done')).toBe('interactive')
    expect(statusLabel('view', 'open', 'done')).toBe('watching · read-only')
    expect(statusLabel('interactive', 'error', 'running', 'The sandbox is closed.')).toBe(
      'The sandbox is closed.',
    )
    expect(statusLabel('replay', 'connecting', 'running')).toBe('saved output')
  })

  it('maps sources to tabs and modes', () => {
    expect(tabIdFor({ kind: 'scan', runId: 'run_1' })).toBe('scan:run_1')
    expect(tabIdFor({ kind: 'shell', workspaceId: 'ws_1', session: '2' })).toBe('shell:ws_1:2')
    expect(modeFor({ kind: 'shell', workspaceId: 'ws_1', session: '1' })).toBe('interactive')
    expect(modeFor({ kind: 'scan', runId: 'run_1' })).toBe('stream')
  })
})

describe('dock helpers', () => {
  it('treats a done scan or an ended connection as finished', () => {
    expect(isFinished(tab({ id: 'a', scan: 'done' }))).toBe(true)
    expect(isFinished(tab({ id: 'a', status: 'closed' }))).toBe(true)
    expect(isFinished(tab({ id: 'a' }))).toBe(false)
  })

  it('closes finished scan tabs after the grace period, never pinned ones or shells', () => {
    const now = 1_000_000_000
    const old = now - AUTO_CLOSE_MS
    const tabs = [
      tab({ id: 'old', finishedAt: old }),
      tab({ id: 'recent', finishedAt: now - 1000 }),
      tab({ id: 'pinned', finishedAt: old, pinned: true }),
      tab({
        id: 'shell',
        finishedAt: old,
        source: { kind: 'shell', workspaceId: 'w', session: '1' },
      }),
      tab({ id: 'running' }),
    ]
    expect(expiredTabs(tabs, now)).toEqual(['old'])
  })

  it('picks the right neighbour after a close, else the left', () => {
    const tabs = [tab({ id: 'a' }), tab({ id: 'b' }), tab({ id: 'c' })]
    expect(nextActive(tabs, 'b')).toBe('c')
    expect(nextActive(tabs, 'c')).toBe('b')
    expect(nextActive([tab({ id: 'a' })], 'a')).toBeNull()
  })

  it('clamps the drawer height', () => {
    expect(clampDockHeight(50, 1000)).toBe(160)
    expect(clampDockHeight(900, 1000)).toBe(700)
    expect(clampDockHeight(300, 1000)).toBe(300)
  })

  it('formats saved logs and file names', () => {
    expect(toTerminalText('a\nb\r\nc')).toBe('a\r\nb\r\nc')
    expect(logFileName('Scan 3f2a91')).toBe('scan-3f2a91.log')
    expect(logFileName('!!!')).toBe('terminal.log')
  })
})

describe('dock store', () => {
  beforeEach(() => {
    useTerminalDock.setState({ tabs: [], active: {} })
    useUiPrefs.setState({ terminalDockOpen: false })
  })

  it('opens a tab once, focuses it and reveals the dock', () => {
    const dock = useTerminalDock.getState()
    const source = { kind: 'scan' as const, runId: 'run_1' }
    dock.openTab({ arcId: 'arc_1', title: 'Scan 1', source })
    dock.openTab({ arcId: 'arc_1', title: 'Scan 1', source })
    expect(useTerminalDock.getState().tabs).toHaveLength(1)
    expect(useTerminalDock.getState().active.arc_1).toBe('scan:run_1')
    expect(useUiPrefs.getState().terminalDockOpen).toBe(true)
  })

  it('can add a tab quietly: no reveal, focus kept', () => {
    const dock = useTerminalDock.getState()
    dock.openTab({ arcId: 'arc_1', title: 'Shell', source: { kind: 'scan', runId: 'a' } })
    useUiPrefs.setState({ terminalDockOpen: false })
    dock.openTab(
      { arcId: 'arc_1', title: 'Scan', source: { kind: 'scan', runId: 'b' } },
      { reveal: false, activate: false },
    )
    expect(useTerminalDock.getState().tabs).toHaveLength(2)
    expect(useTerminalDock.getState().active.arc_1).toBe('scan:a')
    expect(useUiPrefs.getState().terminalDockOpen).toBe(false)
    expect(scanTabTitle('run_01M8XH7VWWE2TBK52X6649YFC9')).toBe('Scan 49yfc9')
  })

  it('a scan start is the render step of a run', () => {
    const at = (payload: Record<string, unknown>) => ({ architectureId: 'arc_1', payload })
    expect(scanStartOf(at({ runId: 'run_1', step: 'render', status: 'passed' }))).toBe('run_1')
    expect(scanStartOf(at({ runId: 'run_1', step: 'checkov' }))).toBeNull()
    expect(scanStartOf(at({ jobId: 'job_1', step: 'render' }))).toBeNull()
  })

  it('stamps finishedAt once and moves focus on close', () => {
    const dock = useTerminalDock.getState()
    dock.openTab({ arcId: 'arc_1', title: 'A', source: { kind: 'scan', runId: 'a' } })
    dock.openTab({ arcId: 'arc_1', title: 'B', source: { kind: 'scan', runId: 'b' } })
    dock.report('scan:a', { scan: 'done' })
    expect(useTerminalDock.getState().tabs[0]!.finishedAt).not.toBeNull()
    dock.closeTab('scan:b')
    expect(useTerminalDock.getState().active.arc_1).toBe('scan:a')
  })
})

describe('agent check tabs', () => {
  const source = { kind: 'check' as const, runId: 'agr_1', toolCallId: 'tcl_1' }

  it('watch read-only, one tab per tool call', () => {
    expect(modeFor(source)).toBe('view')
    expect(acceptsInput('view', 'done')).toBe(false)
    expect(tabIdFor(source)).toBe('check:tcl_1')
    expect(checkTabTitle('sandbox_scan')).toBe('Agent scan')
    expect(checkTabTitle('sandbox_validate')).toBe('Agent validate')
  })

  it('finish when the check is done, like a scan', () => {
    expect(isFinished({ source, status: 'open', scan: 'done' })).toBe(true)
    expect(isFinished({ source, status: 'open', scan: 'running' })).toBe(false)
  })

  it('read the saved session from a stored result', () => {
    expect(logTailOf({ ok: true, logTail: '$ tofu fmt' })).toBe('$ tofu fmt')
    expect(logTailOf({ ok: true, logTail: '' })).toBeNull()
    expect(logTailOf(null)).toBeNull()
  })
})

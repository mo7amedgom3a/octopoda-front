import { describe, expect, it } from 'vitest'

import { nextShellSession, phaseOf, QUICK_COMMANDS, shellTabs, timeLeft } from '@/features/sandbox'
import type { DockTab } from '@/features/terminal'

function shell(workspaceId: string, session: string): DockTab {
  return {
    id: `shell:${workspaceId}:${session}`,
    arcId: 'arc_1',
    title: `Shell ${session}`,
    source: { kind: 'shell', workspaceId, session },
    status: 'open',
    scan: 'running',
    pinned: false,
    finishedAt: null,
  }
}

describe('sandbox helpers', () => {
  it('maps workspace statuses to what the person sees', () => {
    expect(phaseOf(null)).toBe('none')
    expect(phaseOf({ status: 'pending' })).toBe('starting')
    expect(phaseOf({ status: 'provisioning' })).toBe('starting')
    expect(phaseOf({ status: 'ready' })).toBe('ready')
    expect(phaseOf({ status: 'stopped' })).toBe('stopped')
    expect(phaseOf({ status: 'deleting' })).toBe('ending')
    expect(phaseOf({ status: 'failed' })).toBe('failed')
  })

  it('says how long the sandbox has left', () => {
    const now = Date.parse('2026-12-03T10:00:00Z')
    expect(timeLeft('2026-12-03T10:52:30Z', now)).toBe('52 min left')
    expect(timeLeft('2026-12-03T11:05:00Z', now)).toBe('1 h 5 min left')
    expect(timeLeft('2026-12-03T12:00:00Z', now)).toBe('2 h left')
    expect(timeLeft('2026-12-03T10:00:20Z', now)).toBe('expiring')
  })

  it('numbers shells 1–4 per sandbox and reuses freed numbers', () => {
    const tabs = [shell('ws_a', '1'), shell('ws_a', '3'), shell('ws_b', '1')]
    expect(shellTabs(tabs, 'ws_a')).toHaveLength(2)
    expect(nextShellSession(tabs, 'ws_a')).toBe('2')
    expect(nextShellSession(tabs, 'ws_c')).toBe('1')
    const full = ['1', '2', '3', '4'].map((n) => shell('ws_a', n))
    expect(nextShellSession(full, 'ws_a')).toBeNull()
  })

  it('offers the offline Terraform checks as quick commands', () => {
    const commands = QUICK_COMMANDS.map((q) => q.command)
    expect(commands).toContain('tofu init -backend=false')
    expect(commands).toContain('tofu validate')
    expect(commands.some((c) => c.startsWith('checkov'))).toBe(true)
  })
})

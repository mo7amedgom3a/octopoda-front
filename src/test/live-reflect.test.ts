import { QueryClient } from '@tanstack/react-query'

import { applyRunEvent, parseAgentEvent } from '@/features/agent'
import type { LiveRun } from '@/features/agent'
import { changedFolders, changedLines, fileStatuses } from '@/features/versions'
import { routeEvent, useLiveChanges } from '@/services/realtime.service'
import { keys } from '@/shared/api/keys'

describe('fileStatuses', () => {
  it('marks added, modified and removed paths and skips unchanged ones', () => {
    const before = [
      { path: 'main.tf', content: 'module "data" {}\n' },
      { path: 'modules/data/main.tf', content: 'a\n' },
      { path: 'modules/old/main.tf', content: 'x\n' },
    ]
    const after = [
      { path: 'main.tf', content: 'module "data" {}\n' },
      { path: 'modules/data/main.tf', content: 'a\nb\n' },
      { path: 'modules/compute/main.tf', content: 'fn\n' },
    ]
    const statuses = fileStatuses(before, after)
    expect(Object.fromEntries(statuses)).toEqual({
      'modules/data/main.tf': 'modified',
      'modules/compute/main.tf': 'added',
      'modules/old/main.tf': 'removed',
    })
    expect([...changedFolders(statuses)].sort()).toEqual([
      'modules',
      'modules/compute',
      'modules/data',
      'modules/old',
    ])
  })
})

describe('changedLines', () => {
  it('returns the new and edited lines of the new text (1-based)', () => {
    const before = ['resource "a" "x" {', '  name = "x"', '}', ''].join('\n')
    const after = ['resource "a" "x" {', '  name = "y"', '  tags = {}', '}', ''].join('\n')
    expect(changedLines(before, after)).toEqual([2, 3])
  })

  it('finds an insertion in the middle without flagging the lines that moved down', () => {
    const before = ['a', 'b', 'c', 'd'].join('\n')
    const after = ['a', 'b', 'new', 'c', 'd'].join('\n')
    expect(changedLines(before, after)).toEqual([3])
  })

  it('flags every line of a new file and nothing for a pure deletion', () => {
    expect(changedLines('', 'x\ny')).toEqual([1, 2])
    expect(changedLines('a\nb\nc', 'a\nc')).toEqual([])
    expect(changedLines('same', 'same')).toEqual([])
  })
})

describe('routeEvent graph.patched', () => {
  it('refreshes every view derived from the graph', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'invalidateQueries')
    routeEvent(qc, 'arc_1', {
      id: 'evt_1',
      type: 'graph.patched',
      ts: new Date().toISOString(),
      architectureId: 'arc_1',
      revision: 7,
      payload: { revision: 7, changeSetId: 'chs_1', ops: [] },
    })
    const invalidated = spy.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey))
    for (const key of [
      ['terraform', 'arc_1'],
      keys.liveCost('arc_1'),
      ['checks', 'arc_1'],
      ['insights'],
      keys.view('arc_1'),
      keys.dsl('arc_1'),
    ]) {
      expect(invalidated).toContain(JSON.stringify(key))
    }
    expect(useLiveChanges.getState().lastPatch.arc_1?.revision).toBe(7)
  })

  it('refreshes a proposal’s Terraform and checks when the proposal changes', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'invalidateQueries')
    routeEvent(qc, 'arc_1', {
      id: 'evt_2',
      type: 'proposal.updated',
      ts: new Date().toISOString(),
      architectureId: 'arc_1',
      revision: 7,
      payload: { proposalId: 'prp_1' },
    })
    const invalidated = spy.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey))
    expect(invalidated).toContain(JSON.stringify(keys.terraform('arc_1', 'prp_1')))
    expect(invalidated).toContain(JSON.stringify(keys.quickChecks('arc_1', 'prp_1')))
  })

  it('marks a scan as done so the queued-scan hint clears', () => {
    const qc = new QueryClient()
    routeEvent(qc, 'arc_2', {
      id: 'evt_3',
      type: 'run.finished',
      ts: new Date().toISOString(),
      architectureId: 'arc_2',
      revision: 1,
      payload: { runId: 'run_1' },
    })
    expect(useLiveChanges.getState().lastScan.arc_2).toBeGreaterThan(0)
  })
})

describe('agent.proposal terraform changes', () => {
  it('carries the files a proposal changes into the run part', () => {
    const event = parseAgentEvent('agent.proposal', {
      sessionId: 'ses_1',
      runId: 'agr_1',
      seq: 3,
      proposalId: 'prp_1',
      title: 'Add a queue',
      terraform: {
        files: 2,
        added: 14,
        removed: 1,
        changes: [
          { path: 'modules/messaging/main.tf', status: 'added', added: 12, removed: 0 },
          { path: 'main.tf', status: 'modified', added: 2, removed: 1 },
        ],
      },
    })
    expect(event).not.toBeNull()
    const run: LiveRun = {
      id: 'agr_1',
      sessionId: 'ses_1',
      agent: 'planner',
      status: 'running',
      parts: [],
      lastSeq: 0,
      startedAt: 1,
    }
    const next = applyRunEvent(run, event!)
    const part = next.parts.find((item) => item.kind === 'proposal')
    expect(part && part.kind === 'proposal' && part.terraform?.files).toBe(2)
  })
})

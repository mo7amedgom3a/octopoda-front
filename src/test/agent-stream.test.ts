import { applyRunEvent, hydratedRun, parseAgentEvent, resolveInterrupt } from '@/features/agent'
import type { AgentEvent, LiveRun } from '@/features/agent'

/** A run before any frame (the store creates one like this from the first event). */
const blank = (): LiveRun => ({
  id: 'agr_1',
  sessionId: 'ses_1',
  agent: 'planner',
  status: 'running',
  parts: [],
  lastSeq: 0,
  startedAt: 1,
})

function event(type: string, payload: Record<string, unknown> = {}): AgentEvent {
  const parsed = parseAgentEvent(type, {
    sessionId: 'ses_1',
    runId: 'agr_1',
    seq: 1,
    ...payload,
  })
  if (!parsed) throw new Error(`not an agent event: ${type}`)
  return parsed
}

function at(type: string, seq: number, payload: Record<string, unknown> = {}): AgentEvent {
  return event(type, { seq, ...payload })
}

describe('parseAgentEvent', () => {
  it('parses each frame the runner emits', () => {
    expect(at('agent.node', 1, { node: 'plan', agent: 'planner', detail: { steps: ['cost'] } })).toMatchObject(
      { type: 'agent.node', node: 'plan', agent: 'planner', seq: 1 },
    )
    expect(at('agent.token', 2, { text: 'hello ' }).type).toBe('agent.token')
    expect(
      at('agent.tool_call', 3, { toolCallId: 'tcl_1', tool: 'get_findings', arguments: {} }).type,
    ).toBe('agent.tool_call')
    expect(
      at('agent.tool_result', 4, {
        toolCallId: 'tcl_1',
        tool: 'get_findings',
        ok: true,
        denied: false,
        latencyMs: 12,
        summary: { count: 2 },
      }).type,
    ).toBe('agent.tool_result')
    expect(
      at('agent.proposal', 5, {
        proposalId: 'prp_1',
        title: 'Agent: harden',
        costDelta: { currentCents: 100, proposedCents: 80, deltaCents: -20 },
      }).type,
    ).toBe('agent.proposal')
    expect(at('agent.done', 6, { status: 'succeeded', proposalId: 'prp_1' }).type).toBe(
      'agent.done',
    )
    expect(at('agent.error', 7, { error: { code: 'OCTO_AGENT_500_RUNTIME', message: 'boom' } }).type).toBe(
      'agent.error',
    )
  })

  it('skips anything that is not a complete agent frame', () => {
    expect(parseAgentEvent('agent.token', { sessionId: 'ses_1', runId: 'agr_1' })).toBeNull()
    expect(parseAgentEvent('graph.patched', { sessionId: 'ses_1', runId: 'agr_1', seq: 1 })).toBeNull()
    expect(
      parseAgentEvent('agent.done', {
        sessionId: 'ses_1',
        runId: 'agr_1',
        seq: 1,
        status: 'exploded',
      }),
    ).toBeNull()
  })
})

describe('applyRunEvent', () => {
  it('keeps parts in seq order and merges a tool result into its call', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.node', 1, { node: 'plan', agent: 'planner' }))
    run = applyRunEvent(run, at('agent.token', 2, { text: 'Plan: ' }))
    run = applyRunEvent(run, at('agent.tool_call', 3, {
      toolCallId: 'tcl_1',
      tool: 'get_findings',
      arguments: { severity: 'high' },
    }))
    run = applyRunEvent(run, at('agent.token', 4, { text: 'two findings' }))
    run = applyRunEvent(run, at('agent.tool_result', 5, {
      toolCallId: 'tcl_1',
      tool: 'get_findings',
      ok: true,
      denied: false,
      latencyMs: 12,
      summary: { count: 2 },
    }))
    run = applyRunEvent(run, at('agent.proposal', 6, { proposalId: 'prp_1', title: 'Agent: harden' }))
    run = applyRunEvent(run, at('agent.done', 7, { status: 'succeeded', proposalId: 'prp_1' }))

    expect(run.status).toBe('succeeded')
    expect(run.parts.map((part) => part.kind)).toEqual([
      'step',
      'text',
      'tool',
      'text',
      'proposal',
    ])
    const tool = run.parts.find((part) => part.kind === 'tool')
    expect(tool).toMatchObject({
      kind: 'tool',
      id: 'tcl_1',
      tool: 'get_findings',
      state: 'ok',
      latencyMs: 12,
      summary: { count: 2 },
    })
    expect(run.lastSeq).toBe(7)
  })

  it('appends tokens into one text part and starts a new part after a step', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.token', 1, { text: 'one ' }))
    run = applyRunEvent(run, at('agent.token', 2, { text: 'two' }))
    expect(run.parts).toHaveLength(1)
    run = applyRunEvent(run, at('agent.node', 3, { node: 'propose', agent: 'cost' }))
    run = applyRunEvent(run, at('agent.token', 4, { text: 'three' }))
    expect(run.parts.map((part) => part.kind)).toEqual(['text', 'step', 'text'])
    expect(run.parts[0]).toMatchObject({ text: 'one two' })
  })

  it('drops a duplicate frame', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.node', 1, { node: 'plan', agent: 'planner' }))
    const once = run
    run = applyRunEvent(run, at('agent.node', 1, { node: 'plan', agent: 'planner' }))
    expect(run.parts).toHaveLength(1)
    expect(run.parts).toEqual(once.parts)
  })

  it('drops a stale token but still inserts a late discrete part in order', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.token', 4, { text: 'late' }))
    run = applyRunEvent(run, at('agent.node', 2, { node: 'plan', agent: 'planner' }))
    run = applyRunEvent(run, at('agent.token', 3, { text: 'stale' }))
    expect(run.parts.map((part) => part.kind)).toEqual(['step', 'text'])
    expect(run.parts[1]).toMatchObject({ text: 'late' })
  })

  it('turns an orphan tool result into a tool part', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.tool_result', 1, {
      toolCallId: 'tcl_9',
      tool: 'get_estimate',
      ok: false,
      denied: true,
      latencyMs: 3,
      summary: { error: 'denied' },
    }))
    expect(run.parts[0]).toMatchObject({ kind: 'tool', id: 'tcl_9', state: 'denied' })
  })

  it('records an error part and keeps the run open until done', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.error', 1, { error: { code: 'OCTO_AGENT_500_TOOL', message: 'no' } }))
    expect(run.status).toBe('running')
    expect(run.parts[0]).toMatchObject({ kind: 'error', message: 'no' })
  })
})

describe('hydratedRun', () => {
  it('keeps the recorded tool calls, ordered before anything streamed after a reload', () => {
    const run = hydratedRun({
      runId: 'agr_1',
      sessionId: 'ses_1',
      agent: 'security',
      status: 'running',
      startedAt: 5,
      toolCalls: [
        {
          id: 'tcl_1',
          tool: 'get_findings',
          args: { severity: 'high' },
          status: 'ok',
          latencyMs: 8,
          createdAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 'tcl_2',
          tool: 'propose_changes',
          status: 'denied',
          createdAt: '2026-12-01T00:00:01Z',
        },
      ],
    })
    const withLive = applyRunEvent(run, at('agent.token', 1, { text: 'after reload' }))
    expect(withLive.parts.map((part) => part.kind)).toEqual(['tool', 'tool', 'text'])
    expect(withLive.parts[1]).toMatchObject({ id: 'tcl_2', state: 'denied' })
    expect(withLive.lastSeq).toBe(1)
  })
})

describe('interrupts', () => {
  const approval = {
    kind: 'approval',
    prompt: 'The proposal removes 1 item(s) from the architecture.',
    options: ['approve', 'decline'],
  }

  it('parses the interrupt frame and keeps the run paused on done', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.interrupt', 1, { interrupt: approval }))
    run = applyRunEvent(run, at('agent.done', 2, { status: 'interrupted', proposalId: null }))

    expect(run.status).toBe('interrupted')
    expect(run.parts[0]).toMatchObject({ kind: 'interrupt', interrupt: approval })
  })

  it('resolves the newest open interrupt and shows the run as working again', () => {
    let run = blank()
    run = applyRunEvent(run, at('agent.interrupt', 1, { interrupt: approval }))
    run = applyRunEvent(run, at('agent.done', 2, { status: 'interrupted', proposalId: null }))
    run = resolveInterrupt(run, { approve: true })

    expect(run.status).toBe('running')
    expect(run.parts[0]).toMatchObject({
      kind: 'interrupt',
      resolved: { approve: true },
    })
  })
})

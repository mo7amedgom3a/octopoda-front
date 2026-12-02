import { parseAgentEvent, selectActiveRun, useAgentStore } from '@/features/agent'

function frame(type: string, payload: Record<string, unknown> = {}) {
  const event = parseAgentEvent(type, {
    sessionId: 'ses_1',
    runId: 'agr_1',
    seq: 1,
    ...payload,
  })
  if (!event) throw new Error(`not an agent event: ${type}`)
  return event
}

const store = () => useAgentStore.getState()

beforeEach(() => {
  store().reset()
})

describe('agent store', () => {
  it('ignores events for a session this tab does not know', () => {
    store().applyEvent(frame('agent.node', { node: 'plan', agent: 'planner' }))
    expect(store().runs).toEqual({})
  })

  it('creates one live run per run id and applies frames in order', () => {
    store().setActive('arc_1', 'ses_1')
    store().applyEvent(frame('agent.node', { node: 'plan', agent: 'planner' }))
    store().applyEvent(frame('agent.token', { seq: 2, text: 'hello' }))
    store().applyEvent(frame('agent.done', { seq: 3, status: 'succeeded', proposalId: null }))
    const run = store().runs.agr_1!
    expect(run.status).toBe('succeeded')
    expect(run.parts.map((part) => part.kind)).toEqual(['step', 'text'])
  })

  it('keeps the optimistic turn until the run finishes', () => {
    store().setActive('arc_1', 'ses_1')
    const localId = store().beginSend({ sessionId: 'ses_1', text: 'make it fast', agent: 'chat' })
    expect(store().pending.ses_1).toHaveLength(1)
    store().ackSend({ sessionId: 'ses_1', runId: 'agr_1', agent: 'chat', localId })
    expect(store().pending.ses_1?.[0]?.runId).toBe('agr_1')
    expect(store().runs.agr_1?.agent).toBe('chat')
    store().finishRun('agr_1')
    expect(store().runs.agr_1).toBeUndefined()
    expect(store().pending.ses_1).toBeUndefined()
  })

  it('removes a failed send without leaving a run behind', () => {
    store().setActive('arc_1', 'ses_1')
    const localId = store().beginSend({ sessionId: 'ses_1', text: 'oops', agent: 'chat' })
    store().failSend(localId)
    expect(store().pending.ses_1).toBeUndefined()
    expect(store().runs).toEqual({})
  })

  it('does not let a late 202 resurrect a finished run', () => {
    store().setActive('arc_1', 'ses_1')
    store().applyEvent(frame('agent.done', { status: 'succeeded', proposalId: null }))
    store().ackSend({ sessionId: 'ses_1', runId: 'agr_1', agent: 'planner', localId: 'local-1' })
    expect(store().runs.agr_1?.status).toBe('succeeded')
  })

  it('New chat drops the chat and vetoes re-adopting the old id', () => {
    store().setActive('arc_1', 'ses_1')
    store().applyEvent(frame('agent.token', { text: 'hi' }))
    store().newChat('arc_1')
    expect(store().activeByArch.arc_1).toBeUndefined()
    expect(store().forgotten.arc_1).toBe('ses_1')
    expect(store().runs).toEqual({})
    expect(store().known.ses_1).toBeUndefined()
  })

  it('a dropped session is forgotten too', () => {
    store().setActive('arc_1', 'ses_1')
    store().drop('ses_1')
    expect(store().forgotten.arc_1).toBe('ses_1')
    expect(store().known.ses_1).toBeUndefined()
  })

  it('hydrates a running run once, even if the transcript refetches', () => {
    store().setActive('arc_1', 'ses_1')
    const run = {
      id: 'agr_9',
      sessionId: 'ses_1',
      agent: 'security',
      status: 'running' as const,
      parts: [],
      lastSeq: 0,
      startedAt: 1,
    }
    store().hydrateRunning(run)
    store().hydrateRunning(run)
    expect(Object.keys(store().runs)).toEqual(['agr_9'])
  })

  it('selects the newest run still streaming for the chat', () => {
    store().setActive('arc_1', 'ses_1')
    store().applyEvent(frame('agent.done', { status: 'succeeded', proposalId: null }))
    store().applyEvent(
      frame('agent.node', { runId: 'agr_2', seq: 1, node: 'start', agent: 'chat' }),
    )
    expect(selectActiveRun(store().runs, 'ses_1')?.id).toBe('agr_2')
    expect(selectActiveRun(store().runs, 'ses_other')).toBeUndefined()
  })
})

  it('keeps a paused run selectable and records the answer locally', () => {
    store().setActive('arc_1', 'ses_1')
    store().applyEvent(
      frame('agent.interrupt', {
        seq: 1,
        interrupt: { kind: 'question', prompt: 'Which queue?', options: [] },
      }),
    )
    store().applyEvent(frame('agent.done', { seq: 2, status: 'interrupted', proposalId: null }))

    expect(selectActiveRun(store().runs, 'ses_1')?.status).toBe('interrupted')
    store().resolveInterrupt('agr_1', { answer: 'orders-dlq' })
    expect(store().runs.agr_1?.status).toBe('running')
    expect(selectActiveRun(store().runs, 'ses_1')?.parts[0]).toMatchObject({
      kind: 'interrupt',
      resolved: { answer: 'orders-dlq' },
    })
  })

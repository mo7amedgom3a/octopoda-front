import { askAgent, onAgentAsk, takeAgentAsks } from '@/shared/lib/agent-commands'

describe('agent asks', () => {
  it('opens the tab and waits for the chat of that architecture', () => {
    const opened: string[] = []
    const stop = onAgentAsk((ask) => opened.push(ask.arcId))
    askAgent({ arcId: 'arc_1', agent: 'diagram', text: 'Organize the diagram' })
    expect(opened).toEqual(['arc_1'])

    const other: string[] = []
    const stopOther = takeAgentAsks('arc_2', (ask) => other.push(ask.text))
    expect(other).toEqual([]) // not its architecture

    const taken: string[] = []
    const stopTaker = takeAgentAsks('arc_1', (ask) => taken.push(ask.agent))
    expect(taken).toEqual(['diagram'])
    askAgent({ arcId: 'arc_1', agent: 'chat', text: 'again' })
    expect(taken).toEqual(['diagram', 'chat']) // a later ask while mounted
    stop()
    stopOther()
    stopTaker()
  })
})

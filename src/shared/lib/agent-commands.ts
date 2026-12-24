/**
 * Ask the studio's agent chat from elsewhere (the canvas's "Organize with AI"). The studio panel
 * switches to its Agent tab; the chat, once mounted, takes the request and sends it as a turn.
 * A request waits until a chat takes it (the Agent tab mounts the chat lazily).
 */
export interface AgentAsk {
  arcId: string
  agent: string
  text: string
  context?: Record<string, unknown>
}

let pending: AgentAsk | null = null
const openers = new Set<(ask: AgentAsk) => void>()
const takers = new Set<() => void>()

export function askAgent(ask: AgentAsk) {
  pending = ask
  for (const open of openers) open(ask)
  for (const take of takers) take()
}

/** The studio panel: reveal the agent tab for this architecture. */
export function onAgentAsk(open: (ask: AgentAsk) => void): () => void {
  openers.add(open)
  return () => {
    openers.delete(open)
  }
}

/** The chat: take the waiting request for its architecture (once), now and whenever one arrives. */
export function takeAgentAsks(arcId: string, take: (ask: AgentAsk) => void): () => void {
  const poll = () => {
    if (pending && pending.arcId === arcId) {
      const ask = pending
      pending = null
      take(ask)
    }
  }
  takers.add(poll)
  poll()
  return () => {
    takers.delete(poll)
  }
}

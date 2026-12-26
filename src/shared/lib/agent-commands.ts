import type { Mention } from './mentions'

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

let pointed: { arcId: string; mention: Mention } | null = null
const pointOpeners = new Set<(arcId: string) => void>()
const pointTakers = new Set<() => void>()

/** "Mention in chat" on the canvas: the chat opens and the message being written gets `@it`. */
export function mentionInChat(arcId: string, mention: Mention) {
  pointed = { arcId, mention }
  for (const open of pointOpeners) open(arcId)
  for (const take of pointTakers) take()
}

/** The studio panel: reveal the agent tab when something is mentioned. */
export function onMention(open: (arcId: string) => void): () => void {
  pointOpeners.add(open)
  return () => {
    pointOpeners.delete(open)
  }
}

/** The chat: take what was mentioned for its architecture (once), now and whenever it happens. */
export function takeMentions(arcId: string, take: (mention: Mention) => void): () => void {
  const poll = () => {
    if (pointed?.arcId !== arcId) return
    const { mention } = pointed
    pointed = null
    take(mention)
  }
  pointTakers.add(poll)
  poll()
  return () => {
    pointTakers.delete(poll)
  }
}

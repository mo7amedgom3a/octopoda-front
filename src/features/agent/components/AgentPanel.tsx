import { AgentChat } from './AgentChat'

/** The studio panel's Agent tab: the same chat, at studio density, next to the canvas. */
export function AgentPanel({ arcId }: { arcId: string }) {
  return <AgentChat arcId={arcId} variant="panel" />
}

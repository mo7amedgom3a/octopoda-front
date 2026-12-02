/**
 * Proposals this tab should not announce (FE-07). An agent run shows its proposal card inside the
 * chat, so the "New proposal to review" toast would duplicate what is already on screen.
 *
 * Two signals, both owned by the chat surface:
 * - `visibleChats`: at least one agent chat is mounted (the studio tab or the `/agent` page).
 * - `busyChats`: that chat has a run going. The proposal is created mid-run, so the
 *   `proposal.created` event can beat `agent.proposal`; this covers that window.
 *
 * `rememberOwnAgentProposal` covers the tail: a proposal id we already saw in our own stream stays
 * quiet even if the outbox relay delivers `proposal.created` late.
 */
const visibleChats = new Set<string>()
const busyChats = new Set<string>()
const own = new Set<string>()
const LIMIT = 50

export function setAgentChatVisible(surface: string, visible: boolean): void {
  if (visible) visibleChats.add(surface)
  else visibleChats.delete(surface)
}

export function setAgentChatBusy(surface: string, busy: boolean): void {
  if (busy) busyChats.add(surface)
  else busyChats.delete(surface)
}

export function isAgentChatVisible(): boolean {
  return visibleChats.size > 0
}

export function isAgentRunActive(): boolean {
  return busyChats.size > 0
}

export function rememberOwnAgentProposal(proposalId: string | null | undefined): void {
  if (!proposalId) return
  own.add(proposalId)
  if (own.size > LIMIT) own.delete(own.values().next().value!)
}

export function isOwnAgentProposal(proposalId: unknown): boolean {
  return typeof proposalId === 'string' && own.has(proposalId)
}

/** The studio is gone (architecture change, sign-out): nothing should stay suppressed. */
export function resetAgentProposalSignals(): void {
  visibleChats.clear()
  busyChats.clear()
}

/** Tests only: the module outlives a test file otherwise. */
export function resetOwnProposalsForTests(): void {
  visibleChats.clear()
  busyChats.clear()
  own.clear()
}

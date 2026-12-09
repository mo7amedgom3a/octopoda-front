// Agent chat (FE-07). Public API of this feature; other code imports only from here.
export { AgentPanel } from './components/AgentPanel'
export { AgentChatScreen } from './components/AgentChatScreen'
export { InterruptCard } from './components/InterruptCard'
export { AgentProposalCard } from './components/ProposalCard'
export { stepLabel } from './lib/labels'
export { useAgentStream } from './hooks/useAgentStream'
// Pure stream/store helpers, unit-tested directly (the reducer has no React in it).
export {
  applyRunEvent,
  checkWorkspace,
  hydratedRun,
  isSandboxTool,
  resolveInterrupt,
} from './lib/stream'
export { answerLines, recommendedAnswers } from './lib/choices'
export { forgetLastSession, readLastSession, rememberLastSession } from './lib/session-storage'
export { parseAgentEvent } from './schemas/events'
export type { AgentEvent } from './schemas/events'
export type { LiveRun, PendingTurn, RunPart } from './types'
export { selectActiveRun, useAgentStore } from './store'

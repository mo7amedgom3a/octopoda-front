/** Human words for the run's stream nodes (backend `mock/base.py` + `runner.py`). */
const AGENT_NAMES: Record<string, string> = {
  planner: 'Planner',
  chat: 'Co-pilot',
  iac: 'Architect',
  security: 'Security',
  cost: 'Cost',
  reviewer: 'Reviewer',
  classifier: 'Import classifier',
  advisor: 'Reliability',
}

/** Nodes that mean "the model was not used"; the chip renders muted. */
export const FALLBACK_NODES = new Set(['model_error', 'model_invalid', 'budget'])

export function agentName(kind: string, names: Record<string, string> = {}): string {
  return names[kind] ?? AGENT_NAMES[kind] ?? kind
}

export function agentNames(agents: readonly { kind: string; name: string }[] | undefined) {
  return Object.fromEntries((agents ?? []).map((agent) => [agent.kind, agent.name]))
}

function count(detail: Record<string, unknown>, key: string): number | null {
  const value = detail[key]
  return typeof value === 'number' ? value : null
}

/** One chip label per `agent.node`; unknown nodes fall back to the raw name. */
export function stepLabel(
  node: string,
  agent: string,
  detail: Record<string, unknown>,
  names: Record<string, string> = {},
): string {
  switch (node) {
    case 'start':
      return 'Started'
    case 'plan': {
      const steps = detail.steps
      if (Array.isArray(steps) && steps.length > 0) {
        return `Plan · ${steps.map((step) => agentName(String(step), names)).join(', ')}`
      }
      return agent === 'chat' ? 'Reading the architecture' : 'Plan'
    }
    case 'delegate': {
      const to = typeof detail.to === 'string' ? detail.to : null
      return to ? `Handed to ${agentName(to, names)}` : 'Handed off'
    }
    case 'handoff':
      return 'Handed to the planner'
    case 'route':
      return 'Routed'
    case 'design':
      return 'Designed'
    case 'curate': {
      const kept = count(detail, 'kept')
      return kept !== null ? `Curated · ${kept} kept` : 'Curated'
    }
    case 'validate': {
      const ops = count(detail, 'ops')
      return ops !== null ? `Validated ${ops} change${ops === 1 ? '' : 's'}` : 'Validated'
    }
    case 'verify':
      return 'Sandbox check'
    case 'sandbox': {
      const attempt = count(detail, 'attempt')
      return attempt !== null && attempt > 1
        ? `Sandbox test · retry ${attempt - 1}`
        : 'Sandbox test · fmt, init, validate, plan'
    }
    case 'scan':
      return detail.target === 'proposal'
        ? 'Security scan · the proposal (Checkov, sandbox)'
        : 'Security scan · current architecture (Checkov, sandbox)'
    case 'placement': {
      const placed = Array.isArray(detail.placed) ? detail.placed.length : 0
      return placed > 0 ? `Placed ${placed} in the network` : 'Placement'
    }
    case 'sync': {
      const from = count(detail, 'fromRevision')
      const to = count(detail, 'toRevision')
      return from !== null && to !== null
        ? `Architecture changed · r${from} → r${to}`
        : 'Synced with the latest architecture'
    }
    case 'resume':
      return 'Resumed'
    case 'model_error':
    case 'model_invalid':
      return 'Model fallback'
    case 'budget':
      return 'Budget · finished without the model'
    case 'propose': {
      const ops = count(detail, 'ops')
      if (ops !== null) return `Proposed ${ops} change${ops === 1 ? '' : 's'}`
      const fixes = count(detail, 'fixes')
      if (fixes !== null) return `Proposed ${fixes} fix${fixes === 1 ? '' : 'es'}`
      const savings = count(detail, 'savings')
      if (savings !== null) return `Proposed ${savings} saving${savings === 1 ? '' : 's'}`
      return 'Proposed a change'
    }
    case 'repair': {
      const loop = count(detail, 'loop')
      return loop !== null ? `Repairing · pass ${loop}` : 'Repairing'
    }
    case 'finalize':
      return 'Reviewer'
    default:
      return node.charAt(0).toUpperCase() + node.slice(1)
  }
}

/** Run status in one word, for the block and the composer. */
export function runStatusLabel(status: string): string {
  switch (status) {
    case 'running':
      return 'Working'
    case 'succeeded':
      return 'Done'
    case 'failed':
      return 'Failed'
    case 'cancelled':
      return 'Stopped'
    case 'interrupted':
      return 'Paused'
    default:
      return status
  }
}

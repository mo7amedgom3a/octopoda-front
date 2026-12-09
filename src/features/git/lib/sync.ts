import type { JobStep } from '@/components/feedback'
import type { OnboardingOut, SyncStateOut } from '@/shared/api/sdk'

export type SyncStateName = 'in_sync' | 'platform_ahead' | 'git_ahead' | 'diverged' | 'unlinked'

interface StateStyle {
  label: string
  /** One sentence: what it means and what happens next. */
  hint: string
  chip: string
  /** Worth the person's attention (nav badge, banner). */
  attention: boolean
}

export const SYNC_STATE: Record<SyncStateName, StateStyle> = {
  in_sync: {
    label: 'In sync',
    hint: 'The repository and the platform hold the same architecture.',
    chip: 'bg-diff-added-bg text-diff-added-fg',
    attention: false,
  },
  platform_ahead: {
    label: 'Platform ahead',
    hint: 'Applied versions are not in the repository yet; the sync pull request carries them.',
    chip: 'bg-diff-changed-bg text-diff-changed-fg',
    attention: false,
  },
  git_ahead: {
    label: 'Git ahead',
    hint: 'The repository changed; its import waits to be applied.',
    chip: 'bg-diff-changed-bg text-diff-changed-fg',
    attention: false,
  },
  diverged: {
    label: 'Diverged',
    hint: 'Both sides changed the same things. Resolve it on the platform or in git.',
    chip: 'bg-diff-removed-bg text-diff-removed-fg',
    attention: true,
  },
  unlinked: {
    label: 'Not linked yet',
    hint: 'Nothing has been imported from or pushed to the repository yet.',
    chip: 'bg-sunken text-ink-2',
    attention: false,
  },
}

export function stateStyle(state: string | null | undefined): StateStyle {
  return SYNC_STATE[(state ?? 'unlinked') as SyncStateName] ?? SYNC_STATE.unlinked
}

/** The repository needs a person: diverged, or the last merge was a conflict. */
export function needsAttention(state: SyncStateOut | null | undefined): boolean {
  if (!state) return false
  return state.conflict || stateStyle(state.state).attention
}

export function shortSha(sha: string | null | undefined): string {
  return sha ? sha.slice(0, 7) : '—'
}

export interface AutoApplyView {
  status: 'applied' | 'held' | 'conflict' | 'off' | 'resolved'
  text: string
  /** Proposals a person reviews (held or conflict). */
  proposals: string[]
  paths: string[]
}

const HOLD_REASONS: Record<string, string> = {
  'first-import': 'the first import of a repository is always reviewed by a person',
  'not-default-branch': 'only merges to the default branch are applied',
  'auto-apply-off': 'auto-apply is off for this repository',
  'not-configured': 'auto-apply is not available on this deployment',
  'export-running': 'a push to git was running at the same time',
  critical: 'the sync found a critical security finding',
  'too-many-removals': 'it removes more components than auto-apply allows',
  'too-many-ops': 'it changes more than auto-apply allows',
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

/** The last default-branch sync's auto-apply outcome, in words. */
export function autoApplyView(
  outcome: Record<string, unknown> | null | undefined,
): AutoApplyView | null {
  if (!outcome || typeof outcome.status !== 'string') return null
  const reason = typeof outcome.reason === 'string' ? outcome.reason : ''
  const paths = strings(outcome.paths)
  if (outcome.resolved === true) {
    // Held or conflicting, then decided on the platform: nothing waits any more.
    return {
      status: 'resolved',
      text:
        outcome.status === 'conflict'
          ? 'The last merge conflicted; it was resolved on the platform.'
          : 'The last merge was reviewed on the platform.',
      proposals: [],
      paths: [],
    }
  }
  switch (outcome.status) {
    case 'applied': {
      const versions = strings(outcome.versions)
      return {
        status: 'applied',
        text: versions.length
          ? `The last merge was applied as ${versions.length === 1 ? 'a new version' : `${versions.length} versions`}.`
          : 'The last merge was applied.',
        proposals: [],
        paths,
      }
    }
    case 'conflict': {
      const proposal = typeof outcome.proposalId === 'string' ? [outcome.proposalId] : []
      return {
        status: 'conflict',
        // The warehouse's own message ("baseRevision … re-propose") is for API callers, not people.
        text: paths.length
          ? `The last merge and the platform both changed ${paths.length === 1 ? 'the same setting' : `${paths.length} of the same settings`} since the last push. Review the proposal to keep the git values, or reject it to keep the platform's.`
          : 'The last merge conflicts with changes made on the platform since the last push. Review the proposal to decide.',
        proposals: proposal,
        paths,
      }
    }
    case 'held':
    case 'off':
      return {
        status: outcome.status,
        text: `The last merge waits for review: ${HOLD_REASONS[reason] ?? reason ?? 'held'}.`,
        proposals: strings(outcome.pending),
        paths,
      }
    default:
      return null
  }
}

/** Is this proposal the one a git merge conflicted on? */
export function isGitConflict(state: SyncStateOut | null | undefined, proposalId: string): boolean {
  const view = autoApplyView(state?.autoApply)
  return view?.status === 'conflict' && view.proposals.includes(proposalId)
}

// --- onboarding --------------------------------------------------------------------------------

type Report = Record<string, unknown>

function record(value: unknown): Report | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Report) : null
}

export function onboardingReport(onboarding: OnboardingOut): Report {
  return onboarding.report ?? {}
}

/** Steps the runner records when they finish; the others are recorded when they start. */
const RECORDED_DONE = new Set(['detect', 'import'])

/** The stepper: snapshot → detect → import|design → assess → report, from `report.steps`. */
export function onboardingSteps(onboarding: OnboardingOut): JobStep[] {
  const report = onboardingReport(onboarding)
  const seen = new Set(
    (Array.isArray(report.steps) ? report.steps : [])
      .map((item) => record(item)?.step)
      .filter((step): step is string => typeof step === 'string'),
  )
  const middle = onboarding.path === 'design' ? 'design' : 'import'
  const plan = [
    { id: 'snapshot', name: 'Read the repository' },
    { id: 'detect', name: 'Detect infrastructure' },
    {
      id: middle,
      name: onboarding.path === 'design' ? 'Design from the repository' : 'Import the Terraform',
    },
    { id: 'assess', name: 'Assess cost, security and reliability' },
    { id: 'report', name: 'Report' },
  ]
  const finished = onboarding.status === 'succeeded'
  // The step in flight: the one after the last recorded step (or that step, if it records its start).
  let last = -1
  plan.forEach((step, index) => {
    if (seen.has(step.id)) last = index
  })
  const active = last === -1 ? 0 : RECORDED_DONE.has(plan[last]?.id ?? '') ? last + 1 : last
  const activeStatus =
    onboarding.status === 'failed'
      ? 'failed'
      : onboarding.status === 'waiting'
        ? 'waiting'
        : 'running'
  const skipped = record(report.assessment)?.skipped
  return plan.map((step, index) => {
    let status: string
    if (finished) status = step.id === 'assess' && skipped ? 'skipped' : 'done'
    else if (index < active) status = 'done'
    else if (index === active) status = activeStatus
    else status = 'pending'
    return {
      name: step.name,
      status,
      detail:
        index === active && onboarding.status === 'waiting'
          ? 'Waiting for your answers to the design questions'
          : step.id === 'assess' && typeof skipped === 'string'
            ? skipped
            : null,
    }
  })
}

export interface OtherIac {
  type: string
  root: string
  files: string[]
  usedAs: string
}

export function otherIac(onboarding: OnboardingOut): OtherIac[] {
  const items = onboardingReport(onboarding).otherIac
  if (!Array.isArray(items)) return []
  return items
    .map(record)
    .filter((item): item is Report => item !== null)
    .map((item) => ({
      type: String(item.type ?? '?'),
      root: String(item.root ?? '.'),
      files: strings(item.files),
      usedAs: String(item.usedAs ?? ''),
    }))
}

export interface InventoryStack {
  type: string
  root: string
  files: number
  importable: boolean
}

export function inventoryStacks(onboarding: OnboardingOut): InventoryStack[] {
  const stacks = record(onboarding.inventory)?.stacks
  if (!Array.isArray(stacks)) return []
  return stacks
    .map(record)
    .filter((item): item is Report => item !== null)
    .map((item) => ({
      type: String(item.type ?? '?'),
      root: String(item.root ?? '.'),
      files: Array.isArray(item.files) ? item.files.length : Number(item.files ?? 0),
      importable: Boolean(item.importable),
    }))
}

export interface Assessment {
  verdict: 'ok' | 'attention' | 'blocked'
  notes: string[]
  components: number
  bySeverity: Record<string, number>
  introduced: string[]
  blocking: number
  securityFixes: string[]
  securitySkipped: string | null
  proposedCents: number | null
  currentCents: number | null
  deltaCents: number | null
  currency: string
  levers: string[]
  costAdvice: string[]
  reliabilityFixes: string[]
  reliabilityAdvice: string[]
}

function numbers(value: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [key, item] of Object.entries(record(value) ?? {})) {
    if (typeof item === 'number') out[key] = item
  }
  return out
}

const num = (value: unknown) => (typeof value === 'number' ? value : null)

/** The assessment, or `{ skipped }` when it could not run (the proposal still stands). */
export function assessment(onboarding: OnboardingOut): Assessment | { skipped: string } | null {
  const raw = record(onboardingReport(onboarding).assessment)
  if (!raw) return null
  if (typeof raw.skipped === 'string') return { skipped: raw.skipped }
  const review = record(raw.review) ?? {}
  const security = record(raw.security) ?? {}
  const cost = record(raw.cost) ?? {}
  const reliability = record(raw.reliability) ?? {}
  const verdict =
    review.verdict === 'blocked' || review.verdict === 'attention' ? review.verdict : 'ok'
  return {
    verdict,
    notes: strings(review.notes),
    components: num(raw.components) ?? 0,
    bySeverity: numbers(security.bySeverity),
    introduced: strings(security.introduced),
    blocking: num(security.blocking) ?? 0,
    securityFixes: strings(security.fixes),
    securitySkipped: typeof security.skipped === 'string' ? security.skipped : null,
    proposedCents: num(cost.proposedCents),
    currentCents: num(cost.currentCents),
    deltaCents: num(cost.deltaCents),
    currency: typeof cost.currency === 'string' ? cost.currency : 'USD',
    levers: strings(cost.levers),
    costAdvice: strings(cost.advice),
    reliabilityFixes: strings(reliability.fixes),
    reliabilityAdvice: strings(reliability.advice),
  }
}

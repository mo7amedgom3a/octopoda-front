import { useNavigate } from '@tanstack/react-router'
import {
  AlertTriangle,
  FileCode2,
  FlaskConical,
  GitPullRequestArrow,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react'

import { CostDelta } from '@/components/data'
import { DiffChip, ProvenanceTag } from '@/components/status'
import { diffCounts, STATUS_LABEL, useProposalReview } from '@/features/proposals'
import {
  parseRequirementsBrief,
  parseTerraformChanges,
  type AgentCostDelta,
  type AgentRequirementsBrief,
  type AgentTerraformChanges,
} from '../schemas/events'
import { Button } from '@/shared/ui/button'

/**
 * The decision at the end of a run: what the agent prepared, its size and cost delta, and the way
 * into the ghost diff (FE-06). The proposal and its change set are fetched (and refetched on
 * `proposal.updated`), so the card stays truthful after a reload, after the person accepts or
 * rejects it elsewhere, and when the head moves: the warehouse rebases a proposal nobody's edits
 * overlap and the card says so, or shows it stale. `report` is the run's final report: the sandbox
 * test (fmt / init / validate / plan), the head sync and the reviewer's reasons.
 */
export function AgentProposalCard({
  arcId,
  proposalId,
  title,
  costDelta,
  terraform,
  requirements,
  report,
}: {
  arcId: string
  proposalId: string
  title?: string | null
  costDelta?: AgentCostDelta | null
  /** From the live `agent.proposal` event; after a reload it comes from the run report. */
  terraform?: AgentTerraformChanges | null
  /** What the design was sized for (live event, or the run report after a reload). */
  requirements?: AgentRequirementsBrief | null
  report?: Record<string, unknown> | null
}) {
  const navigate = useNavigate()
  const review = useProposalReview(proposalId)
  const proposal = review.proposal.data
  const cents = proposal?.impact.costDeltaCents ?? costDelta?.deltaCents ?? null
  const counts = proposal ? diffCounts(proposal) : null
  const status = proposal?.status ?? 'open'
  const open = status === 'open'
  const verify = verifyOf(report)
  const reasons = reviewReasons(report)
  const code = terraform ?? parseTerraformChanges(report?.terraform)
  const sized = requirements ?? parseRequirementsBrief(report)
  const sync = syncOf(report)
  const placed = placementOf(report)
  const chosen = choicesOf(report)
  const base = review.changeSet.data?.baseRevision ?? null

  return (
    <div data-testid="agent-proposal" className="bg-surface mt-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <ProvenanceTag source="agent" detail={proposal?.client ?? undefined} />
        <span className="text-2xs text-ink-3 ml-auto">{STATUS_LABEL[status]}</span>
      </div>
      <p className="mt-2 text-sm font-medium">
        {proposal?.title ?? title ?? 'Prepared a proposal'}
      </p>
      {(counts || cents != null) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {counts && <DiffChip {...counts} />}
          {cents != null && <CostDelta cents={cents} />}
        </div>
      )}

      {sized && <SizedFor brief={sized} />}

      {code && code.files > 0 && (
        <div data-testid="agent-terraform" className="text-ink-3 mt-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <FileCode2 className="size-3 shrink-0" aria-hidden />
            <span>
              Terraform: {code.files} file{code.files === 1 ? '' : 's'} changed
            </span>
            <span className="text-diff-added-fg tabular-nums">+{code.added}</span>
            <span className="text-diff-removed-fg tabular-nums">−{code.removed}</span>
          </div>
          <ul className="text-2xs mt-1 space-y-0.5 pl-4.5 font-mono">
            {code.changes.slice(0, 4).map((item) => (
              <li key={item.path} className="flex gap-2">
                <span className={item.status === 'removed' ? 'line-through' : undefined}>
                  {item.path}
                </span>
                <span className="text-ink-4">
                  {item.status === 'added' ? 'new' : item.status === 'removed' ? 'removed' : ''}
                </span>
              </li>
            ))}
            {code.changes.length > 4 && <li>+{code.changes.length - 4} more</li>}
          </ul>
        </div>
      )}

      {chosen.length > 0 && <Chosen rows={chosen} />}

      {placed.length > 0 && <Placement items={placed} />}

      {verify && <SandboxTest verify={verify} />}

      {open && review.stale ? (
        <p
          data-testid="agent-sync"
          data-state="stale"
          className="border-diff-changed/40 bg-diff-changed-bg text-diff-changed-fg mt-2 flex items-start gap-1.5 rounded-md border px-2 py-1.5 text-xs"
        >
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span>
            The architecture changed since this was prepared (revision {base} → {review.head}), and
            the change overlaps it. Ask the agent to redo it on the latest version.
          </span>
        </p>
      ) : (
        open &&
        sync && (
          <p
            data-testid="agent-sync"
            data-state={sync.state}
            className="text-ink-3 mt-2 flex items-start gap-1.5 text-xs"
          >
            <RefreshCw className="mt-0.5 size-3 shrink-0" aria-hidden />
            <span>{sync.text}</span>
          </p>
        )
      )}

      {reasons.length > 0 && (
        <ul className="text-2xs text-ink-3 mt-1.5 space-y-0.5">
          {reasons.slice(0, 3).map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      {open && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="xs"
            onClick={() =>
              void navigate({
                to: '/architectures/$architectureId',
                params: { architectureId: arcId },
                search: { proposal: proposalId },
              })
            }
          >
            <GitPullRequestArrow className="size-3" />
            Review proposal
          </Button>
          <Button
            variant="ghost"
            size="xs"
            data-testid="agent-view-code"
            onClick={() =>
              void navigate({
                to: '/architectures/$architectureId/terraform',
                params: { architectureId: arcId },
                search: { proposal: proposalId },
              })
            }
          >
            <FileCode2 className="size-3" />
            View code
          </Button>
        </div>
      )}
    </div>
  )
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function verifyOf(report?: Record<string, unknown> | null) {
  const verify = asRecord(report?.verify)
  if (!verify) return null
  if (verify.ok === null || verify.ok === undefined) {
    return {
      ok: false,
      unavailable:
        typeof verify.skipped === 'string' ? verify.skipped : 'the sandbox was unavailable',
      attempt: 1,
      steps: [] as SandboxStep[],
      plan: null as SandboxPlan,
      diagnostics: [] as string[],
    }
  }
  const steps: SandboxStep[] = (Array.isArray(verify.steps) ? verify.steps : [])
    .map(asRecord)
    .filter((step): step is Record<string, unknown> => step !== null && typeof step.id === 'string')
    .map((step) => ({ id: String(step.id), ok: step.ok === true, skipped: step.skipped === true }))
  const plan = asRecord(verify.plan)
  return {
    ok: verify.ok === true,
    unavailable: null as string | null,
    attempt: typeof verify.attempt === 'number' ? verify.attempt : 1,
    steps,
    plan:
      plan && plan.ok === true && typeof plan.add === 'number'
        ? {
            add: plan.add,
            change: typeof plan.change === 'number' ? plan.change : 0,
            destroy: typeof plan.destroy === 'number' ? plan.destroy : 0,
            missing: Array.isArray(plan.missing) ? plan.missing.map(String) : [],
          }
        : (null as SandboxPlan),
    diagnostics: Array.isArray(verify.diagnostics)
      ? verify.diagnostics.filter((item): item is string => typeof item === 'string')
      : [],
  }
}

type Choice = { display: string; question: string; label: string; effect: string }

/** What the person chose before the design, and what each choice means. */
function Chosen({ rows }: { rows: Choice[] }) {
  return (
    <ul data-testid="agent-placement-choices" className="text-2xs text-ink-3 mt-2 space-y-1">
      {rows.map((row) => (
        <li key={`${row.display}-${row.question}`} data-question={row.question}>
          <span className="text-ink-2 font-medium">
            {row.display}: {row.label.replace(/ \(recommended\)$/, '')}
          </span>
          {row.effect && <span className="block">{row.effect}</span>}
        </li>
      ))}
    </ul>
  )
}

function choicesOf(report?: Record<string, unknown> | null): Choice[] {
  const rows = Array.isArray(report?.placementAnswers) ? report.placementAnswers : []
  return rows
    .map(asRecord)
    .filter((row): row is Record<string, unknown> => row !== null && typeof row.label === 'string')
    .map((row) => ({
      display: String(row.display ?? row.kind ?? ''),
      question: String(row.question ?? ''),
      label: String(row.label),
      effect: typeof row.effect === 'string' ? row.effect : '',
    }))
}

type Placed = {
  handle: string
  kind: string
  vpc: string | null
  subnet: string | null
  tier: string | null
  az: string | null
  groups: { handle: string; how: string }[]
  why: string
}

const GROUP_HOW: Record<string, string> = {
  new: 'new',
  reused: 'reused',
  chosen: 'as designed',
  companion: 'automatic',
}

/** Where each networked resource went (VPC, subnet tier and AZ) and what secures it, with why. */
function Placement({ items }: { items: Placed[] }) {
  return (
    <div data-testid="agent-placement" className="text-ink-3 mt-2 text-xs">
      <p className="flex items-center gap-1.5">
        <MapPin className="size-3 shrink-0" aria-hidden />
        <span>Placement</span>
      </p>
      <ul className="mt-1 space-y-1 pl-4.5">
        {items.slice(0, 6).map((item) => (
          <li key={item.handle} data-handle={item.handle} title={item.why}>
            <span className="text-ink-2 font-mono">{item.handle}</span>
            {item.subnet && (
              <>
                {' → '}
                {item.tier && (
                  <span
                    data-tier={item.tier}
                    className={
                      item.tier === 'public'
                        ? 'bg-diff-changed-bg text-diff-changed-fg text-2xs rounded px-1 py-px'
                        : 'bg-muted text-2xs rounded px-1 py-px'
                    }
                  >
                    {item.tier}
                  </span>
                )}{' '}
                <span className="font-mono">{item.subnet}</span>
                {item.az && <span className="text-ink-4"> · {item.az}</span>}
                {item.vpc && <span className="text-ink-4"> · {item.vpc}</span>}
              </>
            )}
            {item.groups.length > 0 && (
              <span className="block">
                secured by{' '}
                {item.groups.map((group, index) => (
                  <span key={group.handle}>
                    {index > 0 && ', '}
                    <span className="font-mono">{group.handle}</span>
                    <span className="text-ink-4"> ({GROUP_HOW[group.how] ?? group.how})</span>
                  </span>
                ))}
              </span>
            )}
            <span className="text-2xs text-ink-4 block">{item.why}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function placementOf(report?: Record<string, unknown> | null): Placed[] {
  const items = Array.isArray(report?.placement) ? report.placement : []
  const text = (value: unknown) => (typeof value === 'string' ? value : null)
  return items
    .map(asRecord)
    .filter(
      (item): item is Record<string, unknown> => item !== null && typeof item.handle === 'string',
    )
    .map((item) => ({
      handle: String(item.handle),
      kind: text(item.kind) ?? '',
      vpc: text(item.vpc),
      subnet: text(item.subnet),
      tier: text(item.tier),
      az: text(item.az),
      groups: (Array.isArray(item.securityGroups) ? item.securityGroups : [])
        .map(asRecord)
        .filter((group): group is Record<string, unknown> => group !== null)
        .map((group) => ({ handle: String(group.handle), how: String(group.how ?? '') })),
      why: text(item.why) ?? '',
    }))
}

type SandboxStep = { id: string; ok: boolean; skipped: boolean }
type SandboxPlan = { add: number; change: number; destroy: number; missing: string[] } | null

/** The sandbox test of the draft: each Terraform command, and what the plan would do. */
function SandboxTest({ verify }: { verify: NonNullable<ReturnType<typeof verifyOf>> }) {
  if (verify.unavailable) {
    return (
      <p data-testid="agent-verify" data-state="skipped" className="text-ink-4 mt-2 text-xs">
        Sandbox test skipped: {verify.unavailable}
      </p>
    )
  }
  return (
    <div
      data-testid="agent-verify"
      data-state={verify.ok ? 'passed' : 'failed'}
      className={
        verify.ok
          ? 'text-ink-3 mt-2 text-xs'
          : 'border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg mt-2 rounded-md border px-2 py-1.5 text-xs'
      }
    >
      <p className="flex flex-wrap items-center gap-1.5">
        {verify.ok ? (
          <FlaskConical className="size-3 shrink-0" aria-hidden />
        ) : (
          <AlertTriangle className="size-3 shrink-0" aria-hidden />
        )}
        <span>
          {verify.ok ? 'Tested in a sandbox' : 'Sandbox test failed'}
          {verify.attempt > 1 && verify.ok ? ` · fixed after ${verify.attempt - 1} retry` : ''}
        </span>
        {verify.steps.map((step) => (
          <span
            key={step.id}
            data-step={step.id}
            data-ok={step.skipped ? 'skipped' : step.ok}
            className="bg-muted text-2xs rounded px-1 py-px font-mono"
            title={step.skipped ? 'skipped: this sandbox has no provider mirror' : undefined}
          >
            {step.id} {step.skipped ? '–' : step.ok ? '✓' : '✗'}
          </span>
        ))}
      </p>
      {verify.plan && (
        <p data-testid="agent-plan" className="text-2xs mt-1 pl-4.5 tabular-nums">
          Plan: <span className="text-diff-added-fg">+{verify.plan.add} to add</span>
          {' · '}~{verify.plan.change} to change{' · '}
          <span className={verify.plan.destroy > 0 ? 'text-diff-removed-fg' : undefined}>
            −{verify.plan.destroy} to destroy
          </span>
          {verify.plan.missing.length > 0 && ` · ${verify.plan.missing.length} not planned`}
        </p>
      )}
      {!verify.ok && verify.diagnostics.length > 0 && (
        <span className="mt-0.5 block pl-4.5 whitespace-pre-wrap">
          {verify.diagnostics.slice(0, 3).join('\n')}
        </span>
      )}
    </div>
  )
}

function syncOf(report?: Record<string, unknown> | null) {
  const sync = asRecord(report?.sync)
  const state = typeof sync?.state === 'string' ? sync.state : null
  const to = typeof sync?.toRevision === 'number' ? sync.toRevision : null
  if (state === 'rebased') {
    return {
      state,
      text: `The architecture changed while the agent worked; the proposal was rebased onto revision ${to ?? 'latest'} (nothing it touches had changed).`,
    }
  }
  if (state === 'redesigned') {
    return {
      state,
      text: 'An edit made meanwhile overlapped this change, so the agent redesigned it on the latest architecture.',
    }
  }
  return null
}

function reviewReasons(report?: Record<string, unknown> | null): string[] {
  const review = asRecord(report?.review)
  const reasons = review?.reasons
  return Array.isArray(reasons)
    ? reasons.filter((item): item is string => typeof item === 'string')
    : []
}

/** The requirements the person picked, so the proposal shows what it was designed for. */
function SizedFor({ brief }: { brief: AgentRequirementsBrief }) {
  const fit = brief.budgetFit
  return (
    <div data-testid="agent-requirements" className="text-ink-3 mt-2 text-xs">
      <p className="flex flex-wrap items-center gap-1.5">
        <SlidersHorizontal className="size-3 shrink-0" aria-hidden />
        <span>
          {brief.assumed ? 'Sized on assumed requirements' : 'Sized for your requirements'}
          {brief.tier ? ` · ${brief.tier}` : ''}
        </span>
        {fit && (
          <span
            data-testid="agent-budget-fit"
            data-fits={fit.fits}
            className={fit.fits ? 'text-diff-added-fg' : 'text-diff-removed-fg'}
          >
            · {fit.fits ? 'fits' : 'over'} {fit.budget ?? 'the budget'}
          </span>
        )}
      </p>
      <ul className="mt-1 flex flex-wrap gap-1 pl-4.5">
        {brief.labels.map((label) => (
          <li key={label} className="bg-muted text-2xs text-ink-2 rounded px-1.5 py-0.5">
            {label.split(': ').slice(-1)[0]}
          </li>
        ))}
      </ul>
    </div>
  )
}

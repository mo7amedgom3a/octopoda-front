import { useQuery } from '@tanstack/react-query'
import {
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleX,
  Loader2,
  MessageCircleQuestion,
  ScanSearch,
} from 'lucide-react'
import { toast } from 'sonner'

import { formatCents, RelativeTime } from '@/components/data'
import { errorMessage } from '@/components/feedback'
import { StatusBadge } from '@/components/status'
import type { OnboardingOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'

import { useStartOnboarding } from '../api/mutations'
import { onboardingQuery } from '../api/queries'
import {
  assessment,
  type Assessment,
  inventoryStacks,
  onboardingReport,
  onboardingSteps,
  otherIac,
} from '../lib/sync'

const VERDICT = {
  ok: { label: 'Looks good', chip: 'bg-diff-added-bg text-diff-added-fg' },
  attention: { label: 'Worth a look', chip: 'bg-diff-changed-bg text-diff-changed-fg' },
  blocked: { label: 'Blocked', chip: 'bg-diff-removed-bg text-diff-removed-fg' },
} as const

const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const

/**
 * "Understand this repository": import its Terraform, or design from it when there is none, then
 * assess the proposal (cost, security, reliability). Nothing is applied; a person accepts.
 */
export function OnboardingPanel({ architectureId }: { architectureId: string }) {
  const { data: onboarding, isLoading } = useQuery(onboardingQuery(architectureId))
  const start = useStartOnboarding(architectureId)
  const canStart = usePermission('import')
  const onStart = () =>
    start.mutate(undefined, {
      onSuccess: () => toast.success('Onboarding started'),
      onError: (e) => toast.error(errorMessage(e)),
    })

  if (isLoading) return null
  const running = onboarding && ['queued', 'running', 'waiting'].includes(onboarding.status)
  return (
    <section
      className="border-border-subtle space-y-4 rounded-lg border p-4"
      data-testid="git-onboarding"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-medium">
            <ScanSearch className="size-4" aria-hidden /> Repository onboarding
            {onboarding?.path && (
              <Badge variant="outline">
                {onboarding.path === 'import'
                  ? 'Terraform imported'
                  : 'Designed from the repository'}
              </Badge>
            )}
          </h2>
          <p className="text-ink-3 text-sm">
            {onboarding ? (
              <>
                Started <RelativeTime value={onboarding.createdAt} /> · {onboarding.status}
              </>
            ) : (
              'Read the repository, import its Terraform (or design from its code and other infrastructure-as-code), then assess cost, security and reliability.'
            )}
          </p>
        </div>
        {canStart && !running && (
          <Button
            size="sm"
            variant={onboarding ? 'outline' : 'default'}
            onClick={onStart}
            disabled={start.isPending}
          >
            {start.isPending && <Loader2 className="mr-1 size-3.5 animate-spin" />}
            {onboarding ? 'Run again' : 'Onboard repository'}
          </Button>
        )}
      </div>
      {onboarding && <OnboardingBody architectureId={architectureId} onboarding={onboarding} />}
    </section>
  )
}

export function OnboardingBody({
  architectureId,
  onboarding,
}: {
  architectureId: string
  onboarding: OnboardingOut
}) {
  const report = onboardingReport(onboarding)
  const error = report.error as { step?: string; message?: string } | undefined
  const notes = Array.isArray(report.notes) ? (report.notes as string[]) : []
  const result = assessment(onboarding)
  return (
    <div className="space-y-4">
      <ol className="space-y-1.5" data-testid="git-onboarding-steps">
        {onboardingSteps(onboarding).map((step) => (
          <li key={step.name} className="flex items-start gap-2 text-sm">
            <StepIcon status={step.status} />
            <span className={cn(step.status === 'pending' && 'text-ink-3')}>
              {step.name}
              {step.detail && <span className="text-ink-3 block text-xs">{step.detail}</span>}
            </span>
          </li>
        ))}
      </ol>

      {onboarding.status === 'waiting' && onboarding.agentSessionId && (
        <div className="bg-sunken flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-sm">
          <MessageCircleQuestion className="size-4" aria-hidden />
          The designer has questions about your workload.
          <a
            className="text-accent underline"
            href={`/architectures/${architectureId}/agent?session=${encodeURIComponent(onboarding.agentSessionId)}`}
          >
            Answer them in the agent panel
          </a>
        </div>
      )}

      {error && (
        <p role="alert" className="text-danger text-sm">
          Failed at {error.step ?? 'a step'}: {error.message}
        </p>
      )}

      <Inventory onboarding={onboarding} />

      {notes.length > 0 && (
        <ul className="text-ink-2 list-disc pl-5 text-sm">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      {onboarding.proposalId && (
        <p className="text-sm">
          Proposal{' '}
          <a
            className="text-accent font-mono underline"
            href={`/architectures/${architectureId}?proposal=${encodeURIComponent(onboarding.proposalId)}`}
          >
            {onboarding.proposalId}
          </a>{' '}
          <span className="text-ink-3">is open for review. Nothing was applied.</span>
        </p>
      )}

      {result &&
        ('skipped' in result ? (
          <p className="text-ink-3 text-sm">The assessment did not run: {result.skipped}</p>
        ) : (
          <AssessmentView value={result} />
        ))}
    </div>
  )
}

function StepIcon({ status }: { status: string }) {
  if (status === 'done')
    return <CircleCheck className="text-diff-added mt-0.5 size-4 shrink-0" aria-label="done" />
  if (status === 'failed')
    return <CircleX className="text-diff-removed mt-0.5 size-4 shrink-0" aria-label="failed" />
  if (status === 'running')
    return (
      <Loader2 className="text-ink-2 mt-0.5 size-4 shrink-0 animate-spin" aria-label="running" />
    )
  if (status === 'waiting')
    return (
      <MessageCircleQuestion
        className="text-diff-changed mt-0.5 size-4 shrink-0"
        aria-label="waiting"
      />
    )
  if (status === 'skipped')
    return <CircleMinus className="text-ink-4 mt-0.5 size-4 shrink-0" aria-label="skipped" />
  return <CircleDashed className="text-ink-4 mt-0.5 size-4 shrink-0" aria-label="pending" />
}

function Inventory({ onboarding }: { onboarding: OnboardingOut }) {
  const stacks = inventoryStacks(onboarding)
  if (!stacks.length) return null
  const other = new Set(otherIac(onboarding).map((item) => `${item.type}:${item.root}`))
  const usedAs = (type: string, root: string, importable: boolean) => {
    if (importable) return onboarding.path === 'import' ? 'imported' : 'found'
    if (other.has(`${type}:${root}`))
      return onboarding.path === 'design' ? 'design input' : 'reported'
    return 'context'
  }
  return (
    <div>
      <h3 className="text-ink-3 text-2xs mb-1 uppercase">Infrastructure found</h3>
      <ul className="flex flex-wrap gap-2" data-testid="git-inventory">
        {stacks.map((stack) => (
          <li
            key={`${stack.type}:${stack.root}`}
            className="bg-sunken inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs"
          >
            <span className="font-medium">{stack.type}</span>
            <span className="text-ink-3 font-mono">{stack.root}</span>
            <span className="text-ink-3">
              · {stack.files} {stack.files === 1 ? 'file' : 'files'} ·{' '}
              {usedAs(stack.type, stack.root, stack.importable)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function AssessmentView({ value }: { value: Assessment }) {
  const verdict = VERDICT[value.verdict]
  return (
    <div className="space-y-3" data-testid="git-assessment">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        Assessment
        <span className={cn('text-2xs rounded-full px-2 py-0.5', verdict.chip)}>
          {verdict.label}
        </span>
        <span className="text-ink-3 text-xs font-normal">{value.components} components</span>
      </h3>
      {value.notes.length > 0 && (
        <ul className="text-ink-2 list-disc pl-5 text-sm">
          {value.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Part title="Security">
          {value.securitySkipped ? (
            <p className="text-ink-3">Scan skipped: {value.securitySkipped}</p>
          ) : (
            <p className="flex flex-wrap gap-1">
              {SEVERITIES.filter((level) => value.bySeverity[level]).map((level) => (
                <StatusBadge
                  key={level}
                  kind="severity"
                  value={level}
                  count={value.bySeverity[level]}
                />
              ))}
              {!SEVERITIES.some((level) => value.bySeverity[level]) && <span>No findings.</span>}
            </p>
          )}
          <List items={value.introduced} empty={null} />
          <List items={value.securityFixes} empty={null} />
        </Part>
        <Part title="Cost">
          {value.proposedCents != null ? (
            <p>
              <span className="tabular font-medium">
                {formatCents(value.proposedCents, value.currency)}
              </span>
              /month
              {value.deltaCents != null && value.currentCents ? (
                <span className="text-ink-3">
                  {' '}
                  ({value.deltaCents >= 0 ? '+' : ''}
                  {formatCents(value.deltaCents, value.currency)})
                </span>
              ) : null}
            </p>
          ) : (
            <p className="text-ink-3">No estimate.</p>
          )}
          <List items={value.levers} empty="No savings levers." />
        </Part>
        <Part title="Reliability">
          <List
            items={[...value.reliabilityFixes, ...value.reliabilityAdvice]}
            empty="No gaps found."
          />
        </Part>
      </div>
    </div>
  )
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5 text-sm">
      <h4 className="text-ink-3 text-2xs uppercase">{title}</h4>
      {children}
    </div>
  )
}

function List({ items, empty }: { items: string[]; empty: string | null }) {
  if (!items.length) return empty ? <p className="text-ink-3">{empty}</p> : null
  return (
    <ul className="text-ink-2 list-disc space-y-0.5 pl-4 text-xs">
      {items.slice(0, 6).map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

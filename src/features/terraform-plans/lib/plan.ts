import type { TerraformPlanOut, TerraformPlansOut } from '@/shared/api/sdk'

/** What the Terraform page is showing, in one word for its badge. */
export type ReviewState = 'unreviewed' | 'reviewed' | 'stale'

export function reviewState(plans: TerraformPlansOut | undefined): ReviewState {
  const approved = plans?.approved
  if (!approved) return 'unreviewed'
  return approved.stale ? 'stale' : 'reviewed'
}

export const REVIEW_LABEL: Record<ReviewState, string> = {
  unreviewed: 'Unreviewed preview',
  reviewed: 'Reviewed plan',
  stale: 'Plan is stale',
}

/** The draft waiting for a person, if the newest plan is one. */
export function pendingDraft(plans: TerraformPlansOut | undefined): TerraformPlanOut | null {
  const latest = plans?.latest
  return latest && latest.status === 'draft' ? latest : null
}

export function blockingIssues(plan: TerraformPlanOut): number {
  return (plan.issues ?? []).filter((issue) => issue.severity === 'error').length
}

/** A variable default or tfvars value as HCL-ish text (`"db.t3.micro"`, `3`, `true`, `null`). */
export function valueText(value: unknown): string {
  if (value === undefined) return '—'
  if (value === null) return 'null'
  if (typeof value === 'string') return JSON.stringify(value)
  return JSON.stringify(value)
}

/** `orders-db.instance_class, api.memory_size` */
export function bindingsText(binds: { component: string; attr: string }[] | undefined): string {
  return (binds ?? []).map((bind) => `${bind.component}.${bind.attr}`).join(', ')
}

/** "fmt ✓ · validate ✓ · tflint ✗": the sandbox steps of a plan's validation report. */
export function stepsText(plan: TerraformPlanOut): string | null {
  const steps = plan.validation?.steps ?? []
  if (steps.length === 0) return null
  return steps.map((step) => `${step.name} ${step.skipped ? '–' : step.ok ? '✓' : '✗'}`).join(' · ')
}

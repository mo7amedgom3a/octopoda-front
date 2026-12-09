import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { EmptyState, errorMessage } from '@/components/feedback'
import type { TerraformGenerationSpec, TerraformPlanOut, TerraformPlansOut } from '@/shared/api/sdk'
import { isApiError } from '@/shared/api/errors'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'

import { useApprovePlan, useEditPlan } from '../api'
import { bindingsText, blockingIssues, pendingDraft, stepsText, valueText } from '../lib/plan'

type Planner = {
  start: (feedback?: string) => void
  starting: boolean
  running: boolean
}

/**
 * Review a generation plan: what the A10 planner parameterised (variables, outputs, tags,
 * environments, tests), what the sandbox said, and Approve / Re-plan with feedback / Edit.
 * The draft waiting for review is shown first; the plan in force is one click away.
 */
export function PlanReview({
  architectureId,
  plans,
  planner,
}: {
  architectureId: string
  plans: TerraformPlansOut | undefined
  planner: Planner
}) {
  const draft = pendingDraft(plans)
  const approved = plans?.approved ?? null
  const [which, setWhich] = useState<'draft' | 'approved'>('draft')
  const plan = (which === 'approved' ? approved : draft) ?? draft ?? approved
  const [feedback, setFeedback] = useState('')
  const canPlan = usePermission('agent')

  const replan = (
    <div className="flex items-center gap-2">
      <Input
        value={feedback}
        onChange={(event) => setFeedback(event.target.value)}
        placeholder="Feedback for the planner (optional)"
        aria-label="Feedback for the planner"
        className="h-7 text-sm"
        disabled={!canPlan || planner.running}
      />
      <Button
        size="sm"
        variant={plan ? 'outline' : 'default'}
        disabled={!canPlan || planner.running || planner.starting}
        onClick={() => planner.start(feedback)}
      >
        {planner.running || planner.starting ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : plan ? (
          <RefreshCw aria-hidden />
        ) : (
          <Sparkles aria-hidden />
        )}
        {planner.running ? 'Planning…' : plan ? 'Re-plan' : 'Plan Terraform'}
      </Button>
    </div>
  )

  if (!plan) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState
          icon={ClipboardCheck}
          title="No generation plan yet"
          description="The Terraform planner decides which values become variables, adds outputs, tags, environments and tests, and tests it all in the sandbox. You approve the plan before it shapes the Terraform anyone exports."
        />
        {replan}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-col gap-3" data-testid="plan-review">
      {draft && approved && (
        <div className="flex gap-1" role="group" aria-label="Which plan">
          <Button
            size="xs"
            variant={plan === draft ? 'secondary' : 'ghost'}
            onClick={() => setWhich('draft')}
          >
            Draft to review
          </Button>
          <Button
            size="xs"
            variant={plan === approved ? 'secondary' : 'ghost'}
            onClick={() => setWhich('approved')}
          >
            Plan in force
          </Button>
        </div>
      )}
      <PlanHeader plan={plan} />
      {plan.stale && (
        <div className="border-amber-solid/40 bg-amber-bg/40 text-ink-2 flex items-start gap-2 rounded-sm border p-2 text-sm">
          <AlertTriangle className="text-amber-fg mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            The architecture changed since this plan (revision {plan.baseRevision} →{' '}
            {plan.headRevision}). It still applies; re-plan to cover the new components.
          </span>
        </div>
      )}
      <Issues plan={plan} />
      <PlanTabs architectureId={architectureId} plan={plan} />
      <div className="border-border flex flex-col gap-2 border-t pt-3">
        {plan.status === 'draft' && <ApproveButton architectureId={architectureId} plan={plan} />}
        {replan}
      </div>
    </div>
  )
}

function PlanHeader({ plan }: { plan: TerraformPlanOut }) {
  const author = plan.createdBy as { type?: string; id?: string; name?: string }
  const steps = stepsText(plan)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={plan.status === 'approved' ? 'default' : 'outline'}>{plan.status}</Badge>
        <span className="text-ink-4 text-2xs font-mono">{plan.id}</span>
        <span className="text-ink-4 text-2xs">
          {author.type === 'agent' ? 'Terraform planner' : (author.name ?? author.id)} ·{' '}
          {new Date(plan.createdAt).toLocaleString()}
        </span>
      </div>
      {plan.summary && <p className="text-ink-2 text-sm">{plan.summary}</p>}
      <p className="text-ink-3 text-xs" data-testid="plan-validation">
        {steps ? (
          <>
            Sandbox: {steps}
            {plan.validation?.passed ? ' — passed' : ' — failed'}
            {plan.validation?.repairs ? ` after ${plan.validation.repairs} repair(s)` : ''}
          </>
        ) : (
          'Not tested in the sandbox (edited by a person, or the sandbox was unavailable).'
        )}
      </p>
    </div>
  )
}

function Issues({ plan }: { plan: TerraformPlanOut }) {
  const issues = plan.issues ?? []
  if (issues.length === 0) return null
  return (
    <ul className="flex flex-col gap-1 text-sm" aria-label="Issues">
      {issues.map((issue) => (
        <li key={`${issue.path}-${issue.code}`} className="flex items-start gap-2">
          <Badge variant={issue.severity === 'error' ? 'destructive' : 'secondary'}>
            {issue.severity}
          </Badge>
          <span>
            <span className="font-mono text-xs">{issue.path}</span> {issue.message}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ApproveButton({
  architectureId,
  plan,
}: {
  architectureId: string
  plan: TerraformPlanOut
}) {
  const approve = useApprovePlan(architectureId)
  const canApprove = usePermission('propose')
  const blocked = blockingIssues(plan)
  return (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        disabled={!canApprove || blocked > 0 || approve.isPending}
        onClick={() =>
          approve.mutate(plan.id, {
            onSuccess: () =>
              toast.success('Plan approved: the Terraform view and exports now follow it'),
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      >
        <CheckCircle2 aria-hidden />
        Approve plan
      </Button>
      <span className="text-ink-4 text-xs">
        {blocked > 0
          ? `${blocked} error(s) must be fixed first (re-plan or edit the spec).`
          : 'Approving replaces the plan in force; every render and export follows it.'}
      </span>
    </div>
  )
}

function PlanTabs({ architectureId, plan }: { architectureId: string; plan: TerraformPlanOut }) {
  const spec = plan.spec
  const variables = spec.variables ?? []
  const outputs = spec.outputs ?? []
  const environments = spec.environments ?? []
  const tests = spec.tests ?? []
  return (
    <Tabs defaultValue="variables" className="min-h-0">
      <TabsList>
        <TabsTrigger value="variables">Variables ({variables.length})</TabsTrigger>
        <TabsTrigger value="outputs">Outputs ({outputs.length})</TabsTrigger>
        <TabsTrigger value="packaging">Tags & backend</TabsTrigger>
        <TabsTrigger value="environments">Environments ({environments.length})</TabsTrigger>
        <TabsTrigger value="tests">Tests ({tests.length})</TabsTrigger>
        <TabsTrigger value="validation">Validation</TabsTrigger>
        <TabsTrigger value="spec">Spec</TabsTrigger>
      </TabsList>
      <TabsContent value="variables">
        {variables.length === 0 ? (
          <Empty text="No variables: every value stays as designed on the canvas." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Default</TableHead>
                <TableHead>Replaces</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {variables.map((variable) => (
                <TableRow key={variable.name}>
                  <TableCell>
                    <div className="font-mono text-xs">{variable.name}</div>
                    <div className="text-ink-4 text-xs">{variable.description}</div>
                    {(variable.validation ?? []).length > 0 && (
                      <div className="text-ink-4 text-2xs">
                        validated: {variable.validation?.[0]?.error_message}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {variable.type ?? 'string'}
                    {variable.sensitive ? ' (sensitive)' : ''}
                  </TableCell>
                  <TableCell
                    className="max-w-32 truncate font-mono text-xs"
                    title={variable.sensitive ? undefined : valueText(variable.default)}
                  >
                    {variable.sensitive ? '—' : valueText(variable.default)}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {bindingsText(variable.binds)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>
      <TabsContent value="outputs">
        {outputs.length === 0 ? (
          <Empty text="No extra outputs: the entry points (endpoints, queues, buckets…) are output already." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {outputs.map((output) => (
                <TableRow key={output.name}>
                  <TableCell>
                    <div className="font-mono text-xs">{output.name}</div>
                    <div className="text-ink-4 text-xs">{output.description}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {output.component}.{output.attr}
                    {output.sensitive ? ' (sensitive)' : ''}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>
      <TabsContent value="packaging">
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-ink-3">Terraform</dt>
          <dd className="font-mono text-xs">{spec.versions?.terraform ?? '~> 1.9'}</dd>
          <dt className="text-ink-3">AWS provider</dt>
          <dd className="font-mono text-xs">{spec.versions?.aws ?? '~> 6.36'}</dd>
          <dt className="text-ink-3">Backend</dt>
          <dd className="font-mono text-xs">
            {spec.backend?.type === 's3'
              ? `s3://${spec.backend.bucket}/${spec.backend.key} (${spec.backend.region ?? 'provider region'})`
              : 'none (local state)'}
          </dd>
          <dt className="text-ink-3">Tags</dt>
          <dd className="font-mono text-xs">
            {Object.entries(spec.locals?.common_tags ?? {})
              .map(([key, value]) => `${key} = ${value}`)
              .join(', ') || 'only octopoda:* tags'}
          </dd>
          <dt className="text-ink-3">Module moves</dt>
          <dd className="font-mono text-xs">
            {Object.entries(spec.module_overrides ?? {})
              .map(([handle, domain]) => `${handle} → modules/${domain}`)
              .join(', ') || 'none'}
          </dd>
        </dl>
      </TabsContent>
      <TabsContent value="environments">
        {environments.length === 0 ? (
          <Empty text="No environments: one set of defaults." />
        ) : (
          <div className="flex flex-col gap-3">
            {environments.map((environment) => (
              <div key={environment.name}>
                <div className="font-mono text-xs">env/{environment.name}.tfvars</div>
                <pre className="bg-sunken mt-1 rounded-sm p-2 text-xs">
                  {Object.entries(environment.tfvars ?? {})
                    .map(([key, value]) => `${key} = ${valueText(value)}`)
                    .join('\n') || '# no overrides'}
                </pre>
              </div>
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="tests">
        {tests.length === 0 ? (
          <Empty text="No tests." />
        ) : (
          <div className="flex flex-col gap-3">
            {tests.map((test) => (
              <div key={test.name}>
                <div className="font-mono text-xs">tests/{test.name}.tftest.hcl</div>
                <pre className="bg-sunken mt-1 max-h-64 overflow-auto rounded-sm p-2 text-xs">
                  {test.content}
                </pre>
              </div>
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="validation">
        <Validation plan={plan} />
      </TabsContent>
      <TabsContent value="spec">
        <SpecEditor architectureId={architectureId} plan={plan} />
      </TabsContent>
    </Tabs>
  )
}

function Validation({ plan }: { plan: TerraformPlanOut }) {
  const steps = plan.validation?.steps ?? []
  if (steps.length === 0) return <Empty text="This plan was not tested in the sandbox." />
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {steps.map((step) => (
        <li key={step.name}>
          <div className="flex items-center gap-2">
            <Badge variant={step.skipped ? 'secondary' : step.ok ? 'default' : 'destructive'}>
              {step.skipped ? 'skipped' : step.ok ? 'passed' : 'failed'}
            </Badge>
            <span className="font-mono text-xs">{step.name}</span>
          </div>
          {(step.diagnostics ?? []).map((item, index) => (
            <div key={index} className="text-ink-3 mt-1 ml-2 text-xs">
              {String(item.summary ?? '')} {item.detail ? `— ${String(item.detail)}` : ''}
            </div>
          ))}
        </li>
      ))}
    </ul>
  )
}

/** Edit the spec as JSON: saved as a new draft that must check clean (not sandbox-tested). */
function SpecEditor({ architectureId, plan }: { architectureId: string; plan: TerraformPlanOut }) {
  const original = JSON.stringify(plan.spec, null, 2)
  const [draft, setDraft] = useState<{ text: string; from: string }>({
    text: original,
    from: plan.id,
  })
  const text = draft.from === plan.id ? draft.text : original
  const edit = useEditPlan(architectureId)
  const canEdit = usePermission('propose')
  let parsed: TerraformGenerationSpec | null = null
  let invalid: string | null = null
  try {
    parsed = JSON.parse(text) as TerraformGenerationSpec
  } catch (error) {
    invalid = error instanceof Error ? error.message : 'Not JSON'
  }
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        value={text}
        onChange={(event) => setDraft({ text: event.target.value, from: plan.id })}
        className={cn('h-72 font-mono text-xs', invalid && 'border-diff-removed')}
        aria-label="Generation spec (JSON)"
        readOnly={!canEdit}
        spellCheck={false}
      />
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={!canEdit || !parsed || text === original || edit.isPending}
          onClick={() =>
            parsed &&
            edit.mutate(
              { planId: plan.id, spec: parsed },
              {
                onSuccess: () => toast.success('Saved as a new draft'),
                onError: (error) => toast.error(specError(error)),
              },
            )
          }
        >
          Save as new draft
        </Button>
        <span className="text-ink-4 text-xs">
          {invalid ?? 'Checked against the architecture when saved.'}
        </span>
      </div>
    </div>
  )
}

function specError(error: unknown): string {
  if (isApiError(error) && Array.isArray(error.details.issues)) {
    const first = error.details.issues[0] as { path?: string; message?: string } | undefined
    if (first) return `${error.message}: ${first.path} ${first.message}`
  }
  return errorMessage(error)
}

function Empty({ text }: { text: string }) {
  return <p className="text-ink-4 py-2 text-sm">{text}</p>
}

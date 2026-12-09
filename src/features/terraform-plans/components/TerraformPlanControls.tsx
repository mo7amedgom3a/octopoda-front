import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, Loader2 } from 'lucide-react'
import { useState } from 'react'

import { errorMessage } from '@/components/feedback'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { terraformPlansQuery, usePlanTerraform } from '../api'
import { REVIEW_LABEL, pendingDraft, reviewState } from '../lib/plan'
import { PlanReview } from './PlanReview'

/**
 * The Terraform page's review state (Unreviewed preview / Reviewed plan / Plan is stale) and the
 * "Generation plan" sheet: plan with the A10 planner, review its spec, approve it.
 */
export function TerraformPlanControls({
  architectureId,
  projectId,
}: {
  architectureId: string
  projectId: string | undefined
}) {
  const plans = useQuery(terraformPlansQuery(architectureId))
  const planner = usePlanTerraform(architectureId, projectId)
  const [open, setOpen] = useState(false)
  const state = reviewState(plans.data)
  const draft = pendingDraft(plans.data)
  const failed = planner.finished?.status === 'failed' ? planner.finished : undefined

  return (
    <>
      <Badge
        variant={state === 'reviewed' ? 'default' : 'outline'}
        data-testid="terraform-review-state"
        title={
          state === 'unreviewed'
            ? 'Generated straight from the architecture: no approved generation plan yet'
            : undefined
        }
      >
        {REVIEW_LABEL[state]}
      </Badge>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        data-testid="terraform-plan-open"
      >
        {planner.running ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <ClipboardCheck aria-hidden />
        )}
        Generation plan
        {draft && (
          <span
            className="bg-primary ml-0.5 size-1.5 rounded-full"
            aria-label="A draft to review"
          />
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Terraform generation plan</SheetTitle>
            <SheetDescription>
              Every resource is rendered from the architecture. The plan decides how that Terraform
              is parameterised and packaged; once approved it shapes the live view and every export.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            {planner.error && (
              <p className="text-diff-removed-fg mb-2 text-sm">{errorMessage(planner.error)}</p>
            )}
            {failed && (
              <p className="text-diff-removed-fg mb-2 text-sm">
                The planner run failed. Try again.
              </p>
            )}
            <PlanReview architectureId={architectureId} plans={plans.data} planner={planner} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

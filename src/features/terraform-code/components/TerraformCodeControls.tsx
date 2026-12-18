import { useQuery } from '@tanstack/react-query'
import { FileCode2, Loader2 } from 'lucide-react'
import { useState } from 'react'

import { errorMessage } from '@/components/feedback'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { terraformCodesQuery, useGenerateCode } from '../api'
import { CODE_HINT, CODE_LABEL, codeState, pendingCode } from '../lib/code'
import { CodeReview } from './CodeReview'

/**
 * Which Terraform the platform uses (Static render / Agent code / Agent code is stale) and the
 * "Code revisions" sheet: have the agent write the module, review the diff, approve it.
 */
export function TerraformCodeControls({ architectureId }: { architectureId: string }) {
  const codes = useQuery(terraformCodesQuery(architectureId))
  const author = useGenerateCode(architectureId)
  const [open, setOpen] = useState(false)
  const state = codeState(codes.data)
  const draft = pendingCode(codes.data)
  const failed = author.finished?.status === 'failed'

  return (
    <>
      <Badge
        variant={state === 'code' ? 'default' : 'outline'}
        data-testid="terraform-code-state"
        title={CODE_HINT[state]}
        className={state === 'stale' ? 'border-amber-solid/60 text-amber-fg' : undefined}
      >
        {CODE_LABEL[state]}
      </Badge>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        data-testid="terraform-code-open"
      >
        {author.running ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <FileCode2 aria-hidden />
        )}
        Code revisions
        {draft && (
          <span
            className="bg-primary ml-0.5 size-1.5 rounded-full"
            aria-label="A draft to review"
          />
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>Terraform code revisions</SheetTitle>
            <SheetDescription>
              The Terraform author writes the module and proves it in the sandbox (fmt, init,
              validate, tflint, plan). Once approved, its code is what exports, this page and the
              git pull request use, until the architecture changes.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            {author.error && (
              <p className="text-diff-removed-fg mb-2 text-sm">{errorMessage(author.error)}</p>
            )}
            {failed && (
              <p className="text-diff-removed-fg mb-2 text-sm">The author run failed. Try again.</p>
            )}
            {author.running && (
              <p className="text-ink-3 mb-2 inline-flex items-center gap-1 text-sm">
                <Loader2 className="size-3 animate-spin" aria-hidden /> Writing and testing the
                module. This takes a few minutes.
              </p>
            )}
            <CodeReview architectureId={architectureId} codes={codes.data} author={author} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

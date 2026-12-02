import { useState } from 'react'

import { errorMessage } from '@/components/feedback'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import type { FindingOut } from '@/shared/api/sdk'

import type { FixPlan } from '../lib/fixes'

/**
 * Confirms a one-click fix before it becomes a proposal: the title, the exact overrides, and the
 * reminder that nothing is applied. Mounted only when open, so its title state starts fresh.
 */
export function FixDialog({
  finding,
  plan,
  submitting,
  error,
  onClose,
  onSubmit,
}: {
  finding: FindingOut
  plan: FixPlan
  submitting: boolean
  error: unknown
  onClose: () => void
  onSubmit: (title: string) => void
}) {
  const [title, setTitle] = useState(plan.title)
  const canSubmit = title.trim().length > 0 && !submitting

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Propose a fix</DialogTitle>
          <DialogDescription>
            {finding.ruleId} · this creates a proposal for you to review. Nothing changes until you
            accept it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="fix-title">Proposal title</Label>
            <Input
              id="fix-title"
              value={title}
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-2xs text-ink-4 font-medium tracking-wide uppercase">Changes</p>
            <ul className="space-y-1.5">
              {plan.changes.map((change) => (
                <li key={change.field} className="bg-sunken rounded-md border p-2">
                  <p className="font-mono text-xs">{change.field}</p>
                  <pre className="text-2xs text-ink-2 mt-1 overflow-auto font-mono leading-4">
                    {JSON.stringify(change.value, null, 2)}
                  </pre>
                </li>
              ))}
            </ul>
            <p className="text-2xs text-ink-4">
              {plan.ops.length} change {plan.ops.length === 1 ? 'operation' : 'operations'} ·{' '}
              {plan.kind}
            </p>
          </div>

          {error != null && (
            <p role="alert" className="text-diff-removed-fg text-sm">
              {errorMessage(error)}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={() => onSubmit(title.trim())} disabled={!canSubmit}>
            {submitting ? 'Proposing…' : 'Propose fix'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

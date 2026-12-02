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

import type { Version } from '../types'

/** Restore never writes the head: it creates a proposal that has to be reviewed like any other. */
export function RestoreDialog({
  version,
  submitting,
  error,
  onClose,
  onSubmit,
}: {
  version: Version
  submitting: boolean
  error: unknown
  onClose: () => void
  onSubmit: (title: string) => void
}) {
  const [title, setTitle] = useState(`Restore ${version.label}`)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Restore {version.label} as a proposal</DialogTitle>
          <DialogDescription>
            The graph is rebuilt from this version&apos;s manifest as a proposal. The head stays
            unchanged until someone accepts it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="restore-title">Proposal title</Label>
          <Input
            id="restore-title"
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        {error != null && (
          <p role="alert" className="text-diff-removed-fg text-sm">
            {errorMessage(error)}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={() => onSubmit(title.trim() || `Restore ${version.label}`)}
            disabled={submitting}
          >
            {submitting ? 'Restoring…' : 'Restore as proposal'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

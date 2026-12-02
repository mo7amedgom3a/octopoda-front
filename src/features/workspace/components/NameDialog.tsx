import { useState, type ReactNode } from 'react'

import { ErrorState } from '@/components/feedback'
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

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  submitLabel: string
  initialName?: string
  extra?: ReactNode
  onSubmit: (name: string) => Promise<unknown>
}

/** Create / rename dialog with a name field, optional extra fields, and the server error inline. */
export function NameDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {/* DialogContent unmounts when closed, so the form state resets on every open. */}
      <DialogContent>
        <NameForm {...props} />
      </DialogContent>
    </Dialog>
  )
}

function NameForm({
  onOpenChange,
  title,
  description,
  submitLabel,
  initialName = '',
  extra,
  onSubmit,
}: Props) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await onSubmit(name.trim())
          onOpenChange(false)
        } catch (err) {
          setError(err)
        } finally {
          setBusy(false)
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name-field">Name</Label>
          <Input
            id="name-field"
            autoFocus
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        {extra}
      </div>
      {error !== null && <ErrorState error={error} compact />}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !name.trim()}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

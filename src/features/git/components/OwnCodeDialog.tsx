import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useOwnCode } from '@/services/own-code'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'

import { bindingQuery } from '../api/queries'

const SHOWN = 6

/** Asks before an edit to a component that the bound repository's own Terraform defines. */
export function OwnCodeDialog({ arcId }: { arcId: string }) {
  const binding = useQuery(bindingQuery(arcId))
  const managedPath = binding.data?.managedPath ?? null
  const request = useOwnCode((s) => s.request)
  const setManagedRoot = useOwnCode((s) => s.setManagedRoot)

  useEffect(() => {
    setManagedRoot(managedPath)
    return () => setManagedRoot(null)
  }, [managedPath, setManagedRoot])

  const components = request?.components ?? []
  const one = components.length === 1 ? components[0] : undefined
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && request?.answer(false)}>
      <DialogContent className="sm:max-w-md" data-testid="own-code-dialog">
        <DialogHeader>
          <DialogTitle>
            {one
              ? `${one.name} is defined in your repository`
              : `${components.length} components are defined in your repository`}
          </DialogTitle>
          <DialogDescription>
            Octopoda never edits your own Terraform. This changes the architecture here; make the
            same change in your code to keep them in step.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-1 text-sm">
          {components.slice(0, SHOWN).map((c) => (
            <li key={c.id} className="break-all">
              <code className="font-mono text-xs">{c.address}</code>
              <span className="text-ink-2"> in {c.root === '.' ? 'the root folder' : c.root}</span>
            </li>
          ))}
          {components.length > SHOWN && (
            <li className="text-ink-2">and {components.length - SHOWN} more</li>
          )}
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={() => request?.answer(false)}>
            Cancel
          </Button>
          <Button onClick={() => request?.answer(true)}>Change it here</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

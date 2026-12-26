import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'

export interface DeleteRequest {
  names: string[]
  /** Components nested inside the ones being deleted (they go too). */
  nestedCount: number
  onConfirm: () => void
  /** On a page other than the main diagram: deleting still means the whole architecture. */
  everywhere?: boolean
}

/** Confirm with the object's name (README §10). Deleting can't be undone with ⌘Z. */
export function DeleteDialog({
  request,
  onClose,
}: {
  request: DeleteRequest | null
  onClose: () => void
}) {
  const title = request
    ? request.names.length === 1
      ? `Delete ${request.names[0]}?`
      : `Delete ${request.names.length} components?`
    : ''
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {request && request.nestedCount > 0
              ? `${request.nestedCount} nested component${request.nestedCount === 1 ? '' : 's'} and their connections will be deleted too.`
              : 'Its connections will be deleted too.'}{' '}
            {request?.everywhere && 'This removes it from the architecture, not just this page. '}
            The change is recorded in the history.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              request?.onConfirm()
              onClose()
            }}
          >
            {request && request.names.length === 1 ? `Delete ${request.names[0]}` : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

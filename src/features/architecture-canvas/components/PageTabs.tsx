import {
  File,
  KeyRound,
  LayoutDashboard,
  type LucideIcon,
  MoreHorizontal,
  Network,
  Plus,
  Route,
  Share2,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { MAIN_PAGE } from '@/canvas/pages'
import { errorMessage } from '@/components/feedback'
import type { PageKind, PageOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { createPage, deletePage, updatePage } from '../api/pages'

const ICONS: Record<PageKind, LucideIcon> = {
  main: LayoutDashboard,
  network: Network,
  iam: KeyRound,
  dependencies: Share2,
  request_flow: Route,
  custom: File,
}

type Asking =
  { type: 'create' } | { type: 'rename'; page: PageOut } | { type: 'delete'; page: PageOut }

/** The page tabs under the canvas (as in draw.io): built-in pages first, then people's own. */
export function PageTabs({
  arcId,
  pages,
  active,
  editable,
  onOpen,
}: {
  arcId: string
  pages: PageOut[]
  active: string
  editable: boolean
  onOpen: (page: string) => void
}) {
  const [asking, setAsking] = useState<Asking | null>(null)
  const custom = pages.filter((p) => !p.builtin)
  const move = (page: PageOut, by: number) =>
    void updatePage(arcId, page.id, { position: custom.indexOf(page) + by }).catch(
      (error: unknown) => toast.error(errorMessage(error)),
    )
  return (
    <nav
      aria-label="Canvas pages"
      data-testid="page-tabs"
      className="bg-surface flex h-9 shrink-0 items-stretch gap-0.5 overflow-x-auto border-t px-2"
    >
      {pages.map((page) => {
        const Icon = ICONS[page.kind]
        const current = page.id === active
        const at = custom.indexOf(page)
        return (
          <div
            key={page.id}
            className={cn(
              'flex shrink-0 items-center border-t-2 border-transparent',
              current && 'border-primary bg-canvas',
            )}
          >
            <button
              type="button"
              aria-current={current ? 'page' : undefined}
              onClick={() => onOpen(page.id)}
              onDoubleClick={() => {
                if (editable && !page.builtin) setAsking({ type: 'rename', page })
              }}
              className={cn(
                'text-ink-2 hover:text-ink focus-visible:ring-ring flex h-full items-center gap-1.5 rounded-sm px-2.5 text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-inset',
                current && 'text-ink font-medium',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              <span className="max-w-48 truncate">{page.title}</span>
            </button>
            {current && editable && !page.builtin && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Options for ${page.title}`}>
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top">
                  <DropdownMenuItem onSelect={() => setAsking({ type: 'rename', page })}>
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={at === 0} onSelect={() => move(page, -1)}>
                    Move left
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={at === custom.length - 1}
                    onSelect={() => move(page, 1)}
                  >
                    Move right
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setAsking({ type: 'delete', page })}
                  >
                    Delete page
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )
      })}
      {editable && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="my-auto shrink-0"
          aria-label="Add a page"
          onClick={() => setAsking({ type: 'create' })}
        >
          <Plus className="size-4" />
        </Button>
      )}
      {asking?.type === 'create' && (
        <PageNameDialog
          title="New page"
          description="A page is another window on the same architecture, with its own layout."
          action="Create page"
          onClose={() => setAsking(null)}
          onSave={async (title) => onOpen((await createPage(arcId, { title })).id)}
        />
      )}
      {asking?.type === 'rename' && (
        <PageNameDialog
          title="Rename page"
          initial={asking.page.title}
          action="Rename"
          onClose={() => setAsking(null)}
          onSave={async (title) => void (await updatePage(arcId, asking.page.id, { title }))}
        />
      )}
      {asking?.type === 'delete' && (
        <DeletePageDialog
          page={asking.page}
          onClose={() => setAsking(null)}
          onDelete={async () => {
            await deletePage(arcId, asking.page.id)
            onOpen(MAIN_PAGE)
          }}
        />
      )}
    </nav>
  )
}

export function PageNameDialog({
  title,
  description,
  initial = '',
  action,
  onSave,
  onClose,
}: {
  title: string
  description?: string
  initial?: string
  action: string
  onSave: (title: string) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await onSave(name.trim())
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-sm"
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim() && !busy) void save()
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="page-name">Name</Label>
            <Input
              id="page-name"
              autoFocus
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {error && (
              <p role="alert" className="text-diff-removed-fg text-xs">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || busy}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeletePageDialog({
  page,
  onDelete,
  onClose,
}: {
  page: PageOut
  onDelete: () => Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete the page {page.title}?</DialogTitle>
          <DialogDescription>
            Its layout goes with it. The components stay in the architecture and on the other pages.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              onDelete().then(onClose, (error: unknown) => {
                toast.error(errorMessage(error))
                setBusy(false)
              })
            }}
          >
            Delete page
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

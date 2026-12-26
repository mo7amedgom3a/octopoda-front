import { FileMinus2, FilePlus2, ListPlus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { withComponents, withoutComponents } from '@/canvas/pages'
import type { Catalog } from '@/canvas/rules'
import { errorMessage } from '@/components/feedback'
import type { PageOut } from '@/shared/api/sdk'
import { Button } from '@/shared/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/ui/command'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import type { GraphData } from '@/stores/graph'

import { createPage, updatePage } from '../api/pages'
import { PageNameDialog } from './PageTabs'

const listedOn = (page: PageOut) => page.content?.components ?? []

/** What a custom page shows: add components to it, take the selected ones off it. */
export function PageContentMenu({
  arcId,
  pages,
  current,
  graph,
  catalog,
  selected,
  onOpen,
}: {
  arcId: string
  pages: PageOut[]
  current: PageOut | undefined
  graph: GraphData
  catalog: Catalog
  selected: string[]
  onOpen: (page: string) => void
}) {
  const [naming, setNaming] = useState(false)
  // Pages that list their components; a page that shows everything has nothing to add.
  const listing = pages.filter((p) => !p.builtin && !p.content?.all)
  const here = listing.find((p) => p.id === current?.id)
  const others = listing.filter((p) => p.id !== current?.id)

  const change = (page: PageOut, components: string[], done: string) =>
    updatePage(arcId, page.id, { content: { components } }).then(
      () => toast.success(done),
      (error: unknown) => toast.error(errorMessage(error)),
    )

  return (
    <>
      {here && <AddToPage page={here} graph={graph} catalog={catalog} change={change} />}
      {here && selected.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            void change(
              here,
              withoutComponents(listedOn(here), graph.components, selected),
              'Removed from this page. It is still in the architecture.',
            )
          }
        >
          <FileMinus2 className="size-4" />
          Remove from page
        </Button>
      )}
      {selected.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm">
              <FilePlus2 className="size-4" />
              Add to page
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {others.map((page) => (
              <DropdownMenuItem
                key={page.id}
                onSelect={() =>
                  void change(
                    page,
                    withComponents(listedOn(page), graph.components, selected),
                    `Added to ${page.title}`,
                  )
                }
              >
                {page.title}
              </DropdownMenuItem>
            ))}
            {others.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem onSelect={() => setNaming(true)}>
              New page with the selection…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {naming && (
        <PageNameDialog
          title="New page with the selection"
          action="Create page"
          onClose={() => setNaming(false)}
          onSave={async (title) => {
            const components = withComponents([], graph.components, selected)
            onOpen((await createPage(arcId, { title, content: { components } })).id)
          }}
        />
      )}
    </>
  )
}

function AddToPage({
  page,
  graph,
  catalog,
  change,
}: {
  page: PageOut
  graph: GraphData
  catalog: Catalog
  change: (page: PageOut, components: string[], done: string) => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const listed = new Set(listedOn(page))
  const missing = Object.values(graph.components)
    .filter((c) => !listed.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <ListPlus className="size-4" />
          Add existing
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Find a component" />
          <CommandList>
            <CommandEmpty>Everything is on this page already.</CommandEmpty>
            <CommandGroup>
              {missing.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.name} ${c.kind} ${c.id}`}
                  onSelect={() =>
                    void change(
                      page,
                      withComponents(listedOn(page), graph.components, [c.id]),
                      `${c.name} added to the page`,
                    )
                  }
                >
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="text-ink-3 text-2xs truncate">
                    {catalog.get(c.kind)?.displayName ?? c.kind}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

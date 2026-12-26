import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Circle, Diamond, Search, Square, Squircle, StickyNote, Type } from 'lucide-react'
import { useDeferredValue, useState } from 'react'

import type { NewItem } from '@/canvas/drawing/document'
import { useDrawing } from '@/canvas/drawing/store'
import { oneColour } from '@/canvas/drawing/tones'
import { ErrorState } from '@/components/feedback'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'

import { AWS, iconPacksQuery, iconsQuery } from '../api/icons'

export const DECORATION_MIME = 'application/x-octopoda-decoration'
type Add = (what: NewItem) => void

const BASICS: { label: string; icon: typeof Type; what: NewItem }[] = [
  { label: 'Text', icon: Type, what: { type: 'text' } },
  { label: 'Rectangle', icon: Square, what: { type: 'shape', shape: 'rectangle' } },
  { label: 'Rounded', icon: Squircle, what: { type: 'shape', shape: 'rounded' } },
  { label: 'Ellipse', icon: Circle, what: { type: 'shape', shape: 'ellipse' } },
  { label: 'Diamond', icon: Diamond, what: { type: 'shape', shape: 'diamond' } },
  { label: 'Note', icon: StickyNote, what: { type: 'shape', shape: 'note' } },
]
const ALL = 'all'

/** Icons, text and shapes to draw on the page. They never become part of the architecture. */
export function Decorations({ onAdd }: { onAdd: Add }) {
  const [q, setQ] = useState('')
  const [source, setSource] = useState(ALL)
  const needle = useDeferredValue(q.trim())
  const packs = useQuery(iconPacksQuery())
  const icons = useInfiniteQuery(iconsQuery(needle, source === ALL ? null : source))
  const recent = useDrawing((s) => s.recent)
  const urls = useDrawing((s) => s.icons)
  const found = icons.data?.pages.flatMap((p) => p.data) ?? []

  return (
    <>
      <div className="grid grid-cols-3 gap-1 border-b p-2">
        {BASICS.map(({ label, icon: Glyph, what }) => (
          <Tile key={label} label={`Add ${label.toLowerCase()}`} what={what} onAdd={onAdd}>
            <Glyph className="text-ink-2 size-4" />
            <span className="text-2xs text-ink-3">{label}</span>
          </Tile>
        ))}
      </div>
      <div className="space-y-1.5 border-b p-2">
        <div className="relative">
          <Search className="text-ink-4 pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search icons"
            aria-label="Search icons"
            className="h-7 pl-7 text-sm"
          />
        </div>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger size="sm" className="h-7! w-full text-xs" aria-label="Icon pack">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All icons</SelectItem>
            <SelectItem value={AWS}>AWS</SelectItem>
            {packs.data?.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-2">
          {!needle && recent.length > 0 && (
            <section>
              <h3 className="text-2xs text-ink-3 px-1 pb-1 font-medium tracking-[0.3px] uppercase">
                Recent
              </h3>
              <div className="grid grid-cols-5 gap-1">
                {recent.map((key) => (
                  <IconTile key={key} name={key} url={urls[key] ?? null} onAdd={onAdd} />
                ))}
              </div>
            </section>
          )}
          {icons.error ? (
            <ErrorState error={icons.error} onRetry={() => void icons.refetch()} />
          ) : icons.isPending ? (
            <div className="grid grid-cols-5 gap-1">
              {Array.from({ length: 25 }, (_, i) => (
                <Skeleton key={i} className="aspect-square rounded-sm" />
              ))}
            </div>
          ) : found.length === 0 ? (
            <p className="text-ink-3 px-1 py-6 text-center text-sm">No icons match.</p>
          ) : (
            <div className="grid grid-cols-5 gap-1" data-testid="icon-results">
              {found.map((icon) => (
                <IconTile
                  key={icon.id}
                  name={icon.key}
                  title={icon.name}
                  url={icon.url}
                  onAdd={onAdd}
                />
              ))}
            </div>
          )}
          {icons.hasNextPage && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              disabled={icons.isFetchingNextPage}
              onClick={() => void icons.fetchNextPage()}
            >
              {icons.isFetchingNextPage ? 'Loading…' : 'More icons'}
            </Button>
          )}
        </div>
      </ScrollArea>
      <div className="border-t px-1 py-1">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm" className="text-ink-3 w-full text-xs">
              Icon credits and licences
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Icon credits</DialogTitle>
              <DialogDescription>
                The open icon packs on the canvas, who makes them and how they are licensed.
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-3 text-sm">
              {packs.data?.map((p) => (
                <li key={p.id}>
                  <a
                    className="font-medium underline"
                    href={p.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {p.title}
                  </a>{' '}
                  <span className="text-ink-3">{p.version}</span> by {p.author},{' '}
                  <a className="underline" href={p.licenseUrl} target="_blank" rel="noreferrer">
                    {p.license}
                  </a>
                  {p.note && <p className="text-ink-3 text-xs">{p.note}</p>}
                </li>
              ))}
            </ul>
          </DialogContent>
        </Dialog>
      </div>
    </>
  )
}

function IconTile({
  name,
  title = name.split('/').at(-1) ?? name,
  url,
  onAdd,
}: {
  name: string
  title?: string
  url: string | null
  onAdd: Add
}) {
  return (
    <Tile label={`Add icon ${title}`} what={{ type: 'icon', icon: name }} onAdd={onAdd} url={url}>
      {url && (
        <img
          src={url}
          alt=""
          loading="lazy"
          draggable={false}
          // One-colour icons are black; they follow the theme.
          className={cn(
            name.startsWith('open/') ? 'size-5' : 'size-6',
            oneColour(name, url) && 'dark:invert',
          )}
        />
      )}
    </Tile>
  )
}

/** Drag onto the canvas, or click (Enter) to add it at the centre. */
function Tile({
  label,
  what,
  url = null,
  onAdd,
  children,
}: {
  label: string
  what: NewItem
  url?: string | null
  onAdd: Add
  children: React.ReactNode
}) {
  const icon = what.type === 'icon' ? what.icon : undefined
  const know = () => icon && useDrawing.getState().know(icon, url)
  const add = () => {
    know()
    onAdd(what)
  }
  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      title={label.replace(/^Add (icon )?/, '')}
      aria-label={label}
      data-icon={icon}
      onDragStart={(e) => {
        e.dataTransfer.setData(DECORATION_MIME, JSON.stringify(what))
        know()
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={add}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          add()
        }
      }}
      className="hover:bg-muted focus-visible:bg-muted flex min-h-9 cursor-grab flex-col items-center justify-center gap-0.5 rounded-sm py-1 focus-visible:outline-none active:cursor-grabbing"
    >
      {children}
    </div>
  )
}

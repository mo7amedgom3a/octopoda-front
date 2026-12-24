import { Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { KindIcon, type KindCategory, toCategory } from '@/components/data'
import { useCanvasUi } from '@/canvas/ui-store'
import type { KindOut } from '@/shared/api/sdk'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Switch } from '@/shared/ui/switch'

export const KIND_MIME = 'application/x-octopoda-kind'

const GROUPS: { key: KindCategory; label: string }[] = [
  { key: 'network', label: 'Network' },
  { key: 'compute', label: 'Compute' },
  { key: 'data', label: 'Data' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'ai', label: 'AI/ML' },
  { key: 'messaging', label: 'Messaging' },
  { key: 'security', label: 'Security' },
  { key: 'observability', label: 'Observability' },
  { key: 'generic', label: 'Other' },
]

/** Kinds to drag onto the canvas, grouped by category. Enter adds the focused kind. */
export function Palette({
  catalog,
  onAdd,
}: {
  catalog: ReadonlyMap<string, KindOut>
  /** Keyboard / click-to-add: place the kind at the centre of the view. */
  onAdd: (kind: string) => void
}) {
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const setOpen = useCanvasUi((s) => s.setPaletteOpen)
  const setDraggingKind = useCanvasUi((s) => s.setDraggingKind)
  const setDrop = useCanvasUi((s) => s.setDrop)

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const kinds = [...catalog.values()].filter(
      (k) =>
        k.typeKey !== 'generic' &&
        (all || k.role === 'primary') &&
        (!needle || `${k.displayName} ${k.typeKey} ${k.service}`.toLowerCase().includes(needle)),
    )
    return GROUPS.map((g) => ({
      ...g,
      kinds: kinds
        .filter((k) => toCategory(k.category) === g.key)
        .sort(
          (a, b) =>
            Number(b.isContainer) - Number(a.isContainer) ||
            a.displayName.localeCompare(b.displayName),
        ),
    })).filter((g) => g.kinds.length > 0)
  }, [catalog, q, all])

  return (
    <aside
      className="bg-surface flex h-full w-60 shrink-0 flex-col border-r"
      aria-label="Components"
    >
      <div className="flex items-center gap-1 border-b p-2">
        <div className="relative flex-1">
          <Search className="text-ink-4 pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search components"
            aria-label="Search components"
            className="h-7 pl-7 text-sm"
          />
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setOpen(false)}
          aria-label="Close palette"
        >
          <X />
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 p-2">
          {groups.map((g) => (
            <section key={g.key}>
              <h3 className="text-2xs text-ink-3 px-1 pb-1 font-medium tracking-[0.3px] uppercase">
                {g.label}
              </h3>
              <ul className="space-y-0.5">
                {g.kinds.map((k) => (
                  <li key={k.typeKey}>
                    <div
                      role="button"
                      tabIndex={0}
                      draggable
                      aria-label={`Add ${k.displayName}`}
                      data-kind={k.typeKey}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(KIND_MIME, k.typeKey)
                        e.dataTransfer.effectAllowed = 'copy'
                        setDraggingKind(k.typeKey)
                      }}
                      onDragEnd={() => {
                        setDraggingKind(null)
                        setDrop(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onAdd(k.typeKey)
                        }
                      }}
                      onDoubleClick={() => onAdd(k.typeKey)}
                      className="hover:bg-muted focus-visible:bg-muted flex cursor-grab items-center gap-2 rounded-sm px-1.5 py-1.5 text-sm focus-visible:outline-none active:cursor-grabbing"
                    >
                      <KindIcon src={k.iconUrl} category={k.category} size={20} />
                      <span className="truncate">{k.displayName}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {groups.length === 0 && (
            <p className="text-ink-3 px-1 py-6 text-center text-sm">No components match.</p>
          )}
        </div>
      </ScrollArea>
      <div className="flex items-center gap-2 border-t px-3 py-2">
        <Switch id="all-kinds" checked={all} onCheckedChange={setAll} />
        <Label htmlFor="all-kinds" className="text-ink-3 text-xs">
          Show helper kinds
        </Label>
      </div>
    </aside>
  )
}

import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Anchor,
  ArrowLeft,
  ArrowRight,
  Bold,
  BringToFront,
  Cable,
  Copy,
  Group,
  Lock,
  Minus,
  PaintBucket,
  PenLine,
  SendToBack,
  Spline,
  Trash2,
  Type,
  Ungroup,
  Unlock,
} from 'lucide-react'
import { toast } from 'sonner'

import {
  align,
  type Alignment,
  anchorTo,
  distribute,
  type DrawingConnector,
  type DrawingItem,
  group,
  itemRect,
  type ItemStyle,
  type LineStyle,
  type Rects,
  remove,
  reorder,
  type Routing,
  styleItems,
  styleOf,
  type Tone,
  ungroup,
  updateConnectors,
  updateItems,
} from '@/canvas/drawing/document'
import { joinsComponents } from '@/canvas/drawing/lines'
import { nearestComponent } from '@/canvas/drawing/geometry'
import { componentRects, useDrawing, useOpenDrawing } from '@/canvas/drawing/store'
import { lineOf, TONES } from '@/canvas/drawing/tones'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

const SIZES = [10, 12, 14, 18, 24, 32, 48]
const ALIGNMENTS: { to: Alignment; label: string; icon: typeof Bold }[] = [
  { to: 'left', label: 'Align left', icon: AlignStartVertical },
  { to: 'center', label: 'Align centre', icon: AlignCenterVertical },
  { to: 'right', label: 'Align right', icon: AlignEndVertical },
  { to: 'top', label: 'Align top', icon: AlignStartHorizontal },
  { to: 'middle', label: 'Align middle', icon: AlignCenterHorizontal },
  { to: 'bottom', label: 'Align bottom', icon: AlignEndHorizontal },
]

/** What can be done to the selected drawing: style, order, groups, lines. */
export function DrawingToolbar({
  leaves,
  onPromote,
}: {
  /** Components an item can be attached to (not containers). */
  leaves: Rects
  /** Turn a line between two components into a connection of the architecture. */
  onPromote: (line: DrawingConnector) => void
}) {
  const { doc } = useOpenDrawing()
  const selection = useDrawing((s) => s.selection)
  const ids = new Set(selection)
  const items = doc.items.filter((i) => ids.has(i.id))
  const lines = doc.connectors.filter((c) => ids.has(c.id))
  if (items.length + lines.length === 0) return null

  const { edit } = useDrawing.getState()
  const first = items[0]
  const line = lines[0]
  const style = first && styleOf(first)
  const restyle = (change: ItemStyle) => edit((d) => styleItems(d, ids, change))
  const setItems = (change: (i: DrawingItem) => DrawingItem) =>
    edit((d) => updateItems(d, ids, change))
  const setLines = (change: Partial<DrawingConnector>) =>
    edit((d) => updateConnectors(d, ids, (c) => ({ ...c, ...change })))
  const icons = items.length > 0 && items.every((i) => i.type === 'icon')
  const shapes = items.some((i) => i.type === 'shape')
  const locked = items.length > 0 && items.every((i) => i.locked)
  const grouped = items.some((i) => i.group)
  const anchored = items.some((i) => i.anchor)
  const promotable = items.length === 0 && lines.length === 1 && joinsComponents(line!)

  const attach = () => {
    if (anchored) return edit((d) => anchorTo(d, ids, null, componentRects()))
    const host = nearestComponent(itemRect(first!, componentRects()), leaves)
    if (!host) return toast.error('Move it next to a component first.')
    edit((d) => anchorTo(d, ids, host, componentRects()))
    toast('Attached: it moves with the component now')
  }

  return (
    <div
      role="toolbar"
      aria-label="Drawing"
      data-testid="drawing-toolbar"
      className="bg-popover shadow-2 absolute bottom-3 left-1/2 z-20 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-0.5 rounded-md border p-1"
    >
      {promotable && (
        <Button size="sm" variant="secondary" onClick={() => onPromote(line!)}>
          <Cable className="size-4" />
          Make architecture connection
        </Button>
      )}
      {first && style && (
        <>
          {shapes && (
            <Tones
              label="Fill"
              icon={PaintBucket}
              value={style.fill}
              onPick={(fill) => restyle({ fill })}
            />
          )}
          {(shapes || icons) && (
            <Tones
              label={icons ? 'Icon colour' : 'Outline'}
              icon={PenLine}
              value={style.stroke}
              onPick={(stroke) => restyle({ stroke })}
            />
          )}
          {shapes && <Dashes value={style.line} onPick={(value) => restyle({ line: value })} />}
          <Tones
            label="Text colour"
            icon={Type}
            value={style.text}
            onPick={(text) => restyle({ text })}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Text size" className="tabular px-1.5">
                {style.fontSize}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="min-w-20">
              <DropdownMenuRadioGroup
                value={String(style.fontSize)}
                onValueChange={(v) => restyle({ fontSize: Number(v) })}
              >
                {SIZES.map((size) => (
                  <DropdownMenuRadioItem key={size} value={String(size)}>
                    {size}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Tool
            label="Bold"
            icon={Bold}
            on={style.bold}
            onClick={() => restyle({ bold: !style.bold })}
          />
          <Tool
            label={`Text: ${style.align}`}
            icon={{ left: AlignLeft, center: AlignCenter, right: AlignRight }[style.align]}
            onClick={() =>
              restyle({
                align: ({ left: 'center', center: 'right', right: 'left' } as const)[style.align],
              })
            }
          />
          <Divider />
          <Tool
            label={anchored ? 'Detach from the component' : 'Attach to the component next to it'}
            icon={Anchor}
            on={anchored}
            onClick={attach}
          />
          {items.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Align and distribute">
                  <AlignStartVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {ALIGNMENTS.map(({ to, label, icon: Icon }) => (
                  <DropdownMenuItem
                    key={to}
                    onSelect={() => edit((d) => align(d, ids, to, componentRects()))}
                  >
                    <Icon className="size-4" /> {label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={items.length < 3}
                  onSelect={() => edit((d) => distribute(d, ids, 'x', componentRects()))}
                >
                  <AlignHorizontalSpaceAround className="size-4" /> Distribute across
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={items.length < 3}
                  onSelect={() => edit((d) => distribute(d, ids, 'y', componentRects()))}
                >
                  <AlignVerticalSpaceAround className="size-4" /> Distribute down
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {(items.length > 1 || grouped) && (
            <Tool
              label={grouped ? 'Ungroup (⇧⌘G)' : 'Group (⌘G)'}
              icon={grouped ? Ungroup : Group}
              onClick={() => edit((d) => (grouped ? ungroup(d, ids) : group(d, ids)))}
            />
          )}
          <Tool
            label={locked ? 'Unlock' : 'Lock'}
            icon={locked ? Unlock : Lock}
            on={locked}
            onClick={() => setItems((i) => ({ ...i, locked: !locked }))}
          />
        </>
      )}
      {line && (
        <>
          <Tones
            label="Line colour"
            icon={PenLine}
            value={line.tone ?? 'neutral'}
            onPick={(tone) => setLines({ tone })}
          />
          <Dashes value={line.line ?? 'solid'} onPick={(value) => setLines({ line: value })} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Line shape">
                <Spline className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuRadioGroup
                value={line.routing ?? 'elbow'}
                onValueChange={(v) => setLines({ routing: v as Routing })}
              >
                <DropdownMenuRadioItem value="elbow">Right angles</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="straight">Straight</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="curved">Curved</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Tool
            label="Arrow at the start"
            icon={ArrowLeft}
            on={line.startArrow}
            onClick={() => setLines({ startArrow: !line.startArrow })}
          />
          <Tool
            label="Arrow at the end"
            icon={ArrowRight}
            on={line.endArrow}
            onClick={() => setLines({ endArrow: !line.endArrow })}
          />
          {lines.length === 1 && items.length === 0 && (
            <Tool
              label="Label"
              icon={Type}
              onClick={() => useDrawing.getState().setEditing(line.id)}
            />
          )}
        </>
      )}
      <Divider />
      <Tool
        label="Bring to front"
        icon={BringToFront}
        onClick={() => edit((d) => reorder(d, ids, 'front'))}
      />
      <Tool
        label="Send behind the architecture"
        icon={SendToBack}
        onClick={() => edit((d) => reorder(d, ids, 'back'))}
      />
      <Tool label="Duplicate (⌘D)" icon={Copy} onClick={() => useDrawing.getState().duplicate()} />
      <Tool
        label="Delete"
        icon={Trash2}
        disabled={locked && lines.length === 0}
        onClick={() => edit((d) => remove(d, ids))}
      />
    </div>
  )
}

const Divider = () => <span className="bg-border mx-0.5 h-5 w-px" aria-hidden />

function Tool({
  label,
  icon: Icon,
  on,
  disabled,
  onClick,
}: {
  label: string
  icon: typeof Bold
  on?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={on}
          disabled={disabled}
          onClick={onClick}
          className={cn(on && 'bg-muted')}
        >
          <Icon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

function Tones({
  label,
  icon: Icon,
  value,
  onPick,
}: {
  label: string
  icon: typeof Bold
  value: Tone
  onPick: (tone: Tone) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} title={label}>
          <span className="flex flex-col items-center gap-0.5">
            <Icon className="size-3.5" />
            <span
              className="h-0.5 w-3.5 rounded-full"
              style={{ background: value === 'none' ? 'var(--border)' : lineOf(value) }}
            />
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-32">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onPick(v as Tone)}>
          {TONES.map((tone) => (
            <DropdownMenuRadioItem key={tone} value={tone} className="capitalize">
              <span
                className="size-3 rounded-full border"
                style={{ background: tone === 'none' ? 'transparent' : lineOf(tone) }}
              />
              {tone === 'none' ? 'Default' : tone}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Dashes({ value, onPick }: { value: LineStyle; onPick: (line: LineStyle) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Line style" title="Line style">
          <Minus className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-28">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onPick(v as LineStyle)}>
          <DropdownMenuRadioItem value="solid">Solid</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dashed">Dashed</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dotted">Dotted</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

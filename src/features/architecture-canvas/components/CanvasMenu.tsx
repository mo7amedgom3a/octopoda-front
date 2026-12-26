import { AtSign, Ban, Palette } from 'lucide-react'

import { strokeOf } from '@/canvas/drawing/tones'
import type { Tone } from '@/shared/api/sdk'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

export interface CanvasMenuTarget {
  id: string
  x: number
  y: number
}

const COLOURS: { tone: Tone; label: string }[] = [
  { tone: 'neutral', label: 'Grey' },
  { tone: 'blue', label: 'Blue' },
  { tone: 'green', label: 'Green' },
  { tone: 'amber', label: 'Amber' },
  { tone: 'red', label: 'Red' },
  { tone: 'purple', label: 'Purple' },
]

/** The right-click menu of a component or something drawn. */
export function CanvasMenu({
  target,
  tone,
  onClose,
  onMention,
  onTone,
}: {
  target: CanvasMenuTarget | null
  /** The component's colour now. */
  tone?: Tone | null
  onClose: () => void
  onMention?: (id: string) => void
  /** Only for a component someone may edit. `null` takes the colour away. */
  onTone?: (id: string, tone: Tone | null) => void
}) {
  if (!target) return null
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()} modal={false}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          className="pointer-events-none fixed size-0"
          style={{ left: target.x, top: target.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" data-testid="canvas-menu">
        {onMention && (
          <DropdownMenuItem onSelect={() => onMention(target.id)}>
            <AtSign /> Mention in chat
          </DropdownMenuItem>
        )}
        {onTone && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Palette className="mr-2 size-4" /> Appearance
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {COLOURS.map((colour) => (
                <DropdownMenuCheckboxItem
                  key={colour.tone}
                  checked={tone === colour.tone}
                  onSelect={() => onTone(target.id, colour.tone)}
                >
                  <span
                    aria-hidden
                    className="size-3 rounded-full"
                    style={{ backgroundColor: strokeOf(colour.tone) }}
                  />
                  {colour.label}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={!tone} onSelect={() => onTone(target.id, null)}>
                <Ban /> Reset
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

import { useEffect, useRef } from 'react'

import { cn } from '@/shared/lib/utils'
import type { Mention } from '@/shared/lib/mentions'

import type { MentionGroup } from '../hooks/useMentionOptions'
import { optionId } from '../lib/mention-list'
import { MentionGlyph } from './MentionChips'

/** The choices under `@`. The caret stays in the message; arrow keys move `active` from there. */
export function MentionList({
  id,
  groups,
  active,
  onPick,
  onHover,
}: {
  id: string
  groups: MentionGroup[]
  active: number
  onPick: (mention: Mention) => void
  onHover: (index: number) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [active, groups])
  let index = -1
  return (
    <div
      ref={list}
      id={id}
      role="listbox"
      aria-label="Mention something from the canvas"
      data-testid="mention-list"
      className="bg-popover text-popover-foreground shadow-2 absolute inset-x-0 bottom-full z-30 mb-1 max-h-72 overflow-y-auto rounded-lg border p-1"
      // Keep the caret in the message.
      onMouseDown={(e) => e.preventDefault()}
    >
      {groups.map((group) => (
        <div key={group.title} role="group" aria-label={group.title}>
          <p className="text-2xs text-ink-4 px-2 pt-1.5 pb-0.5 font-medium" aria-hidden>
            {group.title}
          </p>
          {group.options.map((mention) => {
            const at = ++index
            return (
              <div
                key={`${mention.type}:${mention.id}`}
                id={optionId(id, at)}
                role="option"
                aria-selected={at === active}
                onMouseMove={() => at !== active && onHover(at)}
                onClick={() => onPick(mention)}
                className={cn(
                  'flex cursor-default items-center gap-2 rounded-md px-2 py-1 text-sm',
                  at === active && 'bg-accent text-accent-foreground',
                )}
              >
                <MentionGlyph mention={mention} />
                <span className="min-w-0 flex-1 truncate">{mention.name}</span>
                {mention.kind && (
                  <span className="text-2xs text-ink-4 max-w-32 truncate">{mention.kind}</span>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

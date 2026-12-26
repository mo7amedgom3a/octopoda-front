import { Send, Square } from 'lucide-react'
import { type KeyboardEvent, type RefObject, useId, useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/shared/ui/button'
import { Textarea } from '@/shared/ui/textarea'
import { insertMention, type Mention, mentionAt } from '@/shared/lib/mentions'

import { useMentionOptions } from '../hooks/useMentionOptions'
import { optionId } from '../lib/mention-list'
import { MentionChip } from './MentionChips'
import { MentionList } from './MentionList'

const MAX = 8_000

/**
 * One row, one primary action (README §2.1): Send, which becomes Stop while a run is going.
 * Enter sends, Shift+Enter is a newline; the draft stays editable during a run. While the agent is
 * waiting for an answer, the composer is blocked: the answer goes in the card in the transcript.
 *
 * `@` offers what is on the canvas. While its list is open, Enter and Tab pick, Escape closes.
 */
export function Composer({
  arcId,
  page = null,
  value,
  onChange,
  onMention,
  selected = [],
  onLeaveOut,
  onSend,
  onStop,
  running = false,
  waiting = false,
  stopping = false,
  disabled = false,
  error,
  onRetry,
  hint = true,
  inputRef,
}: {
  arcId: string
  /** The canvas page next to the chat; null when no canvas is shown. */
  page?: string | null
  value: string
  onChange: (value: string) => void
  /** Remember a picked mention; returns the token that stands for it in the text. */
  onMention: (mention: Mention) => string
  /** What is selected on the canvas: it goes with the message. */
  selected?: Mention[]
  onLeaveOut?: (id: string) => void
  onSend: () => void
  onStop: () => void
  running?: boolean
  waiting?: boolean
  stopping?: boolean
  disabled?: boolean
  error?: string | null
  onRetry?: () => void
  hint?: boolean
  inputRef?: RefObject<HTMLTextAreaElement | null>
}) {
  const own = useRef<HTMLTextAreaElement>(null)
  const input = inputRef ?? own
  const listId = useId()
  // Where the caret goes once the text with the mention is in the box.
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (caret.current === null) return
    input.current?.focus()
    input.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [value, input])
  const [typing, setTyping] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const groups = useMentionOptions(arcId, page, typing?.query ?? null)
  const options = groups.flatMap((group) => group.options)
  const open = typing !== null && options.length > 0
  const current = Math.min(active, options.length - 1)

  function track(el: HTMLTextAreaElement) {
    const next = el.selectionStart === el.selectionEnd ? mentionAt(el.value, el.selectionEnd) : null
    if (next?.start === typing?.start && next?.query === typing?.query) return
    setTyping(next)
    setActive(0)
  }

  function pick(mention: Mention) {
    if (!typing) return
    const end = typing.start + 1 + typing.query.length
    const next = insertMention(value, typing.start, end, onMention(mention))
    setTyping(null)
    onChange(next.text)
    caret.current = next.caret
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (open && !e.nativeEvent.isComposing) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (step) {
        e.preventDefault()
        setActive((current + step + options.length) % options.length)
        return
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault()
        pick(options[current]!)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setTyping(null)
        return
      }
    }
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    if (!running && !waiting && !disabled && value.trim()) onSend()
  }

  return (
    <div className="px-3 py-2">
      {error && (
        <div
          role="alert"
          className="border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg mb-2 flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs"
        >
          <span className="min-w-0 flex-1">{error}</span>
          {onRetry && (
            <Button variant="ghost" size="xs" onClick={onRetry} className="shrink-0">
              Retry
            </Button>
          )}
        </div>
      )}
      {selected.length > 0 && (
        <div
          className="mb-1.5 flex flex-wrap gap-1"
          role="group"
          aria-label="Selected on the canvas"
          data-testid="mention-selection"
        >
          {selected.map((mention) => (
            <MentionChip
              key={`${mention.type}:${mention.id}`}
              mention={mention}
              onRemove={onLeaveOut && (() => onLeaveOut(mention.id))}
            />
          ))}
        </div>
      )}
      <div className="border-border focus-within:border-ring focus-within:ring-ring/40 relative flex items-end gap-1.5 rounded-lg border px-1.5 py-1.5 focus-within:ring-[3px]">
        {open && (
          <MentionList
            id={listId}
            groups={groups}
            active={current}
            onPick={pick}
            onHover={setActive}
          />
        )}
        <Textarea
          ref={input}
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open ? optionId(listId, current) : undefined}
          aria-label="Message the agent"
          placeholder={
            waiting
              ? 'Answer the question above to continue…'
              : 'Ask the agent to change or explain this architecture…'
          }
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            track(e.target)
          }}
          onSelect={(e) => track(e.currentTarget)}
          onBlur={() => setTyping(null)}
          onKeyDown={onKeyDown}
          maxLength={MAX}
          rows={1}
          disabled={waiting}
          className="max-h-40 min-h-8 flex-1 resize-none border-0 bg-transparent px-1.5 py-1 text-sm shadow-none focus-visible:ring-0 disabled:opacity-60 dark:bg-transparent"
        />
        {running ? (
          <Button
            size="sm"
            variant="outline"
            onClick={onStop}
            disabled={stopping}
            aria-label={stopping ? 'Stopping the run' : 'Stop the run'}
          >
            <Square className="size-3" />
            {stopping ? 'Stopping…' : 'Stop'}
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={onSend}
            disabled={disabled || !value.trim()}
            aria-label="Send message"
          >
            <Send className="size-3.5" />
            Send
          </Button>
        )}
      </div>
      {hint && (
        <p className="text-2xs text-ink-4 mt-1 px-1">
          {waiting
            ? 'The agent is waiting for your answer above.'
            : 'Enter to send · Shift+Enter for a new line · @ to mention'}
        </p>
      )}
    </div>
  )
}

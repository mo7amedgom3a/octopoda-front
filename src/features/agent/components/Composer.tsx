import { Send, Square } from 'lucide-react'
import type { KeyboardEvent, RefObject } from 'react'

import { Button } from '@/shared/ui/button'
import { Textarea } from '@/shared/ui/textarea'

const MAX = 8_000

/**
 * One row, one primary action (README §2.1): Send, which becomes Stop while a run is going.
 * Enter sends, Shift+Enter is a newline; the draft stays editable during a run. While the agent is
 * waiting for an answer, the composer is blocked: the answer goes in the card in the transcript.
 */
export function Composer({
  value,
  onChange,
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
  value: string
  onChange: (value: string) => void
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
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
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
      <div className="border-border focus-within:border-ring focus-within:ring-ring/40 flex items-end gap-1.5 rounded-lg border px-1.5 py-1.5 focus-within:ring-[3px]">
        <Textarea
          ref={inputRef}
          aria-label="Message the agent"
          placeholder={
            waiting
              ? 'Answer the question above to continue…'
              : 'Ask the agent to change or explain this architecture…'
          }
          value={value}
          onChange={(e) => onChange(e.target.value)}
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
            : 'Enter to send · Shift+Enter for a new line'}
        </p>
      )}
    </div>
  )
}

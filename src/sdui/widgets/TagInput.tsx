import { X } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/shared/lib/utils'

/** A list of strings: Enter or comma adds, Backspace on empty removes the last. */
export function TagInput({
  id,
  value,
  onChange,
  disabled,
  invalid,
  placeholder = 'Add a value',
}: {
  id?: string
  value: string[] | null | undefined
  onChange: (next: string[]) => void
  disabled?: boolean
  invalid?: boolean
  placeholder?: string
}) {
  const [draft, setDraft] = useState('')
  const tags = value ?? []
  const commit = () => {
    const t = draft.trim().replace(/,$/, '')
    if (t && !tags.includes(t)) onChange([...tags, t])
    setDraft('')
  }
  return (
    <div
      className={cn(
        'bg-surface focus-within:ring-ring/50 flex min-h-8 flex-wrap items-center gap-1 rounded-sm border px-1.5 py-1 text-sm focus-within:ring-[3px]',
        invalid && 'border-destructive',
        disabled && 'opacity-60',
      )}
    >
      {tags.map((t) => (
        <span
          key={t}
          className="bg-muted text-2xs inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono"
        >
          {t}
          {!disabled && (
            <button
              type="button"
              aria-label={`Remove ${t}`}
              onClick={() => onChange(tags.filter((x) => x !== t))}
            >
              <X className="text-ink-3 hover:text-ink size-3" />
            </button>
          )}
        </span>
      ))}
      <input
        id={id}
        disabled={disabled}
        value={draft}
        placeholder={tags.length === 0 ? placeholder : ''}
        onChange={(e) => {
          const parts = e.target.value.split(',')
          if (parts.length === 1) return setDraft(e.target.value)
          // Every part before the last comma is a finished value; the rest keeps typing.
          const done = parts
            .slice(0, -1)
            .map((p) => p.trim())
            .filter((p) => p && !tags.includes(p))
          if (done.length > 0) onChange([...tags, ...new Set(done)])
          setDraft(parts.at(-1) ?? '')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
            onChange(tags.slice(0, -1))
          }
        }}
        onBlur={commit}
        className="placeholder:text-ink-4 min-w-16 flex-1 bg-transparent px-1 py-0.5 font-mono text-xs outline-none placeholder:font-sans"
      />
    </div>
  )
}

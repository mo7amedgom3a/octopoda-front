import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/shared/lib/utils'

/** Public id (`arc_…`), ARN or hash in mono with a copy button. Never truncate without copy. */
export function IdChip({
  value,
  truncate = 18,
  className,
}: {
  value: string
  truncate?: number
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const shown =
    value.length > truncate ? `${value.slice(0, truncate - 6)}…${value.slice(-5)}` : value
  return (
    <button
      type="button"
      title={value}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        })
      }}
      className={cn(
        'group bg-sunken text-2xs text-ink-2 hover:text-ink inline-flex h-5 max-w-full items-center gap-1 rounded-sm px-1.5 font-mono',
        className,
      )}
    >
      <span className="truncate">{shown}</span>
      {copied ? (
        <Check className="text-diff-added size-3 shrink-0" aria-label="Copied" />
      ) : (
        <Copy className="size-3 shrink-0 opacity-50 group-hover:opacity-100" aria-label="Copy" />
      )}
    </button>
  )
}

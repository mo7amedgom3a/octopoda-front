import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/shared/lib/utils'

/** Mono block for JSON, `.octo`, HCL, logs. Copy in the corner. */
export function CodeBlock({
  code,
  className,
  maxHeight = 360,
}: {
  code: string | unknown
  className?: string
  maxHeight?: number
}) {
  const text = typeof code === 'string' ? code : JSON.stringify(code, null, 2)
  const [copied, setCopied] = useState(false)
  return (
    <div className={cn('group bg-sunken relative rounded-lg border', className)}>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 1200)
          })
        }
        className="text-ink-3 hover:bg-muted hover:text-ink absolute top-2 right-2 rounded-sm p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        aria-label="Copy"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
      <pre
        className="text-ink-2 overflow-auto p-3 font-mono text-xs leading-5"
        style={{ maxHeight }}
      >
        {text}
      </pre>
    </div>
  )
}

import { ChevronRight, CircleCheck, CircleX, Loader2, ShieldAlert } from 'lucide-react'

import { CodeBlock } from '@/components/data'
import { cn } from '@/shared/lib/utils'

import type { ToolPart, ToolState } from '../types'

const ICON: Record<ToolState, typeof CircleCheck> = {
  running: Loader2,
  ok: CircleCheck,
  error: CircleX,
  denied: ShieldAlert,
}

const TONE: Record<ToolState, string> = {
  running: 'text-ink-3',
  ok: 'text-diff-added',
  error: 'text-diff-removed',
  denied: 'text-diff-changed',
}

/** A recorded tool call: the chip says what ran; arguments and the stored result open on demand. */
export function ToolStep({ part, dense }: { part: ToolPart; dense?: boolean }) {
  const Icon = ICON[part.state]
  const result = part.result ?? part.summary
  return (
    <details className="group">
      <summary
        className={cn(
          'text-2xs text-ink-3 inline-flex h-5 cursor-pointer list-none items-center gap-1.5 rounded-sm px-1',
          'hover:bg-muted hover:text-ink-2 focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none',
          '[&::-webkit-details-marker]:hidden',
        )}
      >
        <ChevronRight className="size-3 transition-transform group-open:rotate-90" />
        <Icon
          className={cn('size-3 shrink-0', TONE[part.state], part.state === 'running' && 'animate-spin')}
          aria-hidden
        />
        <span className="font-mono">{part.tool}</span>
        {part.state === 'denied' && <span>blocked</span>}
        {part.latencyMs != null && (
          <span className="text-ink-4 tabular">{part.latencyMs} ms</span>
        )}
        <span className="sr-only">{part.state}</span>
      </summary>
      <div className={cn('space-y-1', dense ? 'pl-5' : 'pl-6')}>
        {part.arguments !== undefined && part.arguments !== null && (
          <>
            <p className="text-ink-4 text-2xs uppercase tracking-wide">Arguments</p>
            <CodeBlock code={part.arguments} maxHeight={180} />
          </>
        )}
        {result !== undefined && result !== null && (
          <>
            <p className="text-ink-4 text-2xs uppercase tracking-wide">Result</p>
            <CodeBlock code={result} maxHeight={220} />
          </>
        )}
      </div>
    </details>
  )
}

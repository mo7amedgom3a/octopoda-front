import { ChevronRight } from 'lucide-react'

import { CodeBlock } from '@/components/data'
import { cn } from '@/shared/lib/utils'

import { stepLabel } from '../lib/labels'
import type { StepPart } from '../types'

/** One `agent.node` as a chip; the node's detail is one click away, never streamed as JSON. */
export function AgentStep({
  part,
  names,
}: {
  part: StepPart
  names?: Record<string, string>
}) {
  const label = stepLabel(part.node, part.agent, part.detail, names)
  const hasDetail = Object.keys(part.detail).length > 0
  const chip = (
    <span className="text-2xs text-ink-2 inline-flex items-center gap-1.5">
      <span className="bg-ink-4 size-1.5 rounded-full" aria-hidden />
      {label}
    </span>
  )
  if (!hasDetail)
    return (
      <span data-testid="agent-step" className="inline-flex h-5 items-center">
        {chip}
      </span>
    )
  return (
    <details className="group">
      <summary
        data-testid="agent-step"
        className={cn(
          'text-2xs text-ink-2 bg-muted inline-flex h-5 cursor-pointer list-none items-center gap-1.5 rounded-full px-2 font-medium',
          'hover:bg-border focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none',
          '[&::-webkit-details-marker]:hidden',
        )}
      >
        <ChevronRight className="text-ink-3 size-3 transition-transform group-open:rotate-90" />
        {label}
      </summary>
      <CodeBlock code={part.detail} maxHeight={200} className="mt-1.5" />
    </details>
  )
}

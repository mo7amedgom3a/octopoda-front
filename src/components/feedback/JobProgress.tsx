import { ChevronRight, CircleCheck, CircleDashed, CircleX, Loader2 } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/shared/lib/utils'

export interface JobStep {
  name: string
  /** pending | running | passed/succeeded/done | failed/error | skipped */
  status: string
  detail?: string | null
}

const DONE = /^(passed|succeeded|success|done|completed|finished|ok)$/
const FAILED = /^(failed|error|cancelled|canceled)$/
const RUNNING = /^(running|in_progress|started|active)$/

function StepIcon({ status }: { status: string }) {
  if (DONE.test(status))
    return <CircleCheck className="text-diff-added size-3.5" aria-label="done" />
  if (FAILED.test(status))
    return <CircleX className="text-diff-removed size-3.5" aria-label="failed" />
  if (RUNNING.test(status))
    return <Loader2 className="text-ink-2 size-3.5 animate-spin" aria-label="running" />
  return <CircleDashed className="text-ink-4 size-3.5" aria-label={status} />
}

/**
 * Long work in place (README §2.5): a one-line chip ("Scanning · 2/4") that expands to steps,
 * then to the raw log.
 */
export function JobProgress({
  label,
  status,
  steps = [],
  log,
  className,
}: {
  label: string
  status: string
  steps?: JobStep[]
  log?: string[]
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [showLog, setShowLog] = useState(false)
  const done = steps.filter((s) => DONE.test(s.status)).length
  const current = steps.find((s) => RUNNING.test(s.status))
  return (
    <div className={cn('bg-surface rounded-lg border text-sm', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <StepIcon status={status} />
        <span className="font-medium">{label}</span>
        {steps.length > 0 && (
          <span className="text-ink-3 tabular">
            · {current ? current.name : `${done}/${steps.length}`}
          </span>
        )}
        <ChevronRight
          className={cn('text-ink-3 ml-auto size-4 transition-transform', open && 'rotate-90')}
        />
      </button>
      {open && (
        <div className="space-y-1 border-t px-3 py-2">
          {steps.map((s) => (
            <div key={s.name} className="flex items-center gap-2">
              <StepIcon status={s.status} />
              <span className={cn(DONE.test(s.status) ? 'text-ink-2' : 'text-ink')}>{s.name}</span>
              {s.detail && <span className="text-ink-3 truncate text-xs">{s.detail}</span>}
            </div>
          ))}
          {log && log.length > 0 && (
            <>
              <button
                type="button"
                className="text-ink-3 pt-1 text-xs underline-offset-2 hover:underline"
                onClick={() => setShowLog((v) => !v)}
              >
                {showLog ? 'Hide log' : 'Show log'}
              </button>
              {showLog && (
                <pre className="bg-sunken text-2xs text-ink-2 max-h-60 overflow-auto rounded-sm p-2 font-mono leading-4">
                  {log.join('\n')}
                </pre>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

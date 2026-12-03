import {
  ChevronRight,
  CircleCheck,
  CircleX,
  Loader2,
  ShieldAlert,
  SquareTerminal,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { CodeBlock } from '@/components/data'
import { Button } from '@/shared/ui/button'
import { cn } from '@/shared/lib/utils'
import { useUiPrefs } from '@/stores/ui-prefs.store'
import {
  checkTabTitle,
  logTailOf,
  replayFor,
  TerminalPanel,
  ticketFor,
  type TerminalSource,
  useTerminalDock,
} from '@/features/terminal'

import { isSandboxTool } from '../lib/stream'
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

interface ToolStepProps {
  part: ToolPart
  dense?: boolean
  /** The agent run (`agr_…`): a sandbox check's shell is watched through it. */
  runId?: string
  /** The architecture whose dock "Open in dock" uses. */
  arcId?: string
}

/**
 * A recorded tool call: the chip says what ran; arguments and the stored result open on demand.
 * A sandbox check (`sandbox_validate` / `sandbox_scan`) also streams its shell, read-only, while it
 * runs, and keeps "Show output" (its saved session) once it has finished.
 */
export function ToolStep({ part, dense, runId, arcId }: ToolStepProps) {
  const Icon = ICON[part.state]
  const raw = part.result ?? part.summary
  const logTail = part.logTail ?? logTailOf(raw) ?? undefined
  const result = withoutLog(raw)
  const check = isSandboxTool(part.tool) && part.id && runId ? part.id : null
  return (
    <div className="space-y-1">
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
            className={cn(
              'size-3 shrink-0',
              TONE[part.state],
              part.state === 'running' && 'animate-spin',
            )}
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
              <p className="text-ink-4 text-2xs tracking-wide uppercase">Arguments</p>
              <CodeBlock code={part.arguments} maxHeight={180} />
            </>
          )}
          {result !== undefined && result !== null && (
            <>
              <p className="text-ink-4 text-2xs tracking-wide uppercase">Result</p>
              <CodeBlock code={result} maxHeight={220} />
            </>
          )}
        </div>
      </details>
      {check && runId && (
        <CheckOutput
          runId={runId}
          toolCallId={check}
          tool={part.tool}
          running={part.state === 'running'}
          started={Boolean(part.workspaceId)}
          logTail={logTail}
          arcId={arcId}
          dense={dense}
        />
      )}
    </div>
  )
}

/** The check's shell: live while it runs (once its sandbox exists), its saved session after. */
function CheckOutput({
  runId,
  toolCallId,
  tool,
  running,
  started,
  logTail,
  arcId,
  dense,
}: {
  runId: string
  toolCallId: string
  tool: string
  running: boolean
  started: boolean
  logTail?: string
  arcId?: string
  dense?: boolean
}) {
  const [shown, setShown] = useState(false)
  const source = useMemo<TerminalSource>(
    () => ({ kind: 'check', runId, toolCallId }),
    [runId, toolCallId],
  )
  const getTicket = useMemo(() => () => ticketFor(source), [source])
  const getReplay = useMemo(() => replayFor(source), [source])
  const title = checkTabTitle(tool)
  const popOut = arcId
    ? () => {
        const dock = useTerminalDock.getState()
        dock.openTab({ arcId, title, source })
        useUiPrefs.getState().setTerminalDockOpen(true)
      }
    : undefined

  if (running) {
    if (!started) return null
    return (
      <div className={dense ? 'pl-5' : 'pl-6'}>
        <TerminalPanel
          mode="view"
          getTicket={getTicket}
          getReplay={getReplay}
          title={title}
          ariaLabel={`${title}: live sandbox output (read-only)`}
          testId="check-terminal"
          className="h-40"
          releaseWhenDone
          onPopOut={popOut}
        />
      </div>
    )
  }
  if (!logTail) return null
  return (
    <div className={cn('space-y-1', dense ? 'pl-5' : 'pl-6')}>
      <Button
        variant="ghost"
        size="sm"
        className="text-2xs text-ink-3 h-6 gap-1.5 px-1.5"
        aria-expanded={shown}
        onClick={() => setShown((value) => !value)}
      >
        <SquareTerminal className="size-3" aria-hidden />
        {shown ? 'Hide output' : 'Show output'}
      </Button>
      {shown && (
        <TerminalPanel
          mode="replay"
          log={logTail}
          title={title}
          ariaLabel={`${title}: saved sandbox output`}
          testId="check-replay"
          className="h-40"
        />
      )}
    </div>
  )
}

/** The result without its session log (that has its own view, and is 32 KB of text). */
function withoutLog(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('logTail' in value)) return value
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'logTail'))
}

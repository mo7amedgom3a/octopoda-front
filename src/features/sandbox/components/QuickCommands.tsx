import { sendToTerminal, type DockTab } from '@/features/terminal'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import { QUICK_COMMANDS } from '../lib/sandbox'

/** Chips above a shell: each types its command into that shell and presses Enter. */
export function QuickCommands({ tab }: { tab: DockTab }) {
  const ready = tab.status === 'open'
  return (
    <div
      className="bg-surface flex h-8 shrink-0 items-center gap-1 overflow-x-auto border-b px-2"
      role="toolbar"
      aria-label="Quick commands"
    >
      <span className="text-2xs text-ink-4 mr-1 shrink-0 tracking-wide uppercase">Run</span>
      {QUICK_COMMANDS.map((quick) => (
        <Tooltip key={quick.label}>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="xs"
              className="shrink-0 font-mono"
              disabled={!ready}
              onClick={() => sendToTerminal(tab.id, `${quick.command}\r`)}
            >
              {quick.label}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {quick.hint}: <code className="font-mono">{quick.command}</code>
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

import { Link } from '@tanstack/react-router'
import { ChevronDown, Maximize2, Pin, PinOff, SquareTerminal, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, type PointerEvent } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'

import { EmptyState } from '@/components/feedback'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { useUiPrefs } from '@/stores/ui-prefs.store'

import { clampDockHeight, expiredTabs, isFinished, modeFor, type DockTab } from '../lib/dock'
import { statusDot } from '../lib/status'
import { replayFor, ticketFor } from '../lib/tickets'
import { registerTerminal, useArcTabs, useTerminalDock } from '../store/dock.store'
import { TerminalPanel } from './TerminalPanel'

/**
 * Terminal dock (README §7). One component, two places: a resizable drawer under every
 * architecture page, and the full-height Terminal page. It stays mounted across studio pages so
 * shells keep running while the person moves around; inactive tabs are only hidden.
 */
export function TerminalDock({
  arcId,
  variant,
  emptyAction,
  actions,
  shellBar,
}: {
  arcId: string
  variant: 'drawer' | 'page'
  /** What the empty state offers (the sandbox start button lives in another feature). */
  emptyAction?: React.ReactNode
  /** Controls in the tab bar (sandbox status and menu, from the sandbox feature). */
  actions?: React.ReactNode
  /** A bar above each shell tab (quick commands), given that tab. */
  shellBar?: (tab: DockTab) => React.ReactNode
}) {
  const tabs = useArcTabs(arcId)
  const activeId = useTerminalDock((s) => s.active[arcId] ?? null)
  const open = useUiPrefs((s) => s.terminalDockOpen)
  const setOpen = useUiPrefs((s) => s.setTerminalDockOpen)
  const height = useUiPrefs((s) => s.terminalDockHeight)
  const page = variant === 'page'
  const visible = page || open
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0] ?? null

  useHotkeys('ctrl+backquote', () => setOpen(!useUiPrefs.getState().terminalDockOpen), {
    preventDefault: true,
    enableOnFormTags: true,
    enableOnContentEditable: true,
    enabled: !page,
  })

  // Finished scan tabs close themselves after a while unless pinned.
  useEffect(() => {
    const timer = setInterval(() => {
      const dock = useTerminalDock.getState()
      const expired = expiredTabs(dock.tabs, Date.now())
      if (expired.length > 0) dock.closeTabs(expired)
    }, 30_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <section
      aria-label="Terminal"
      data-testid="terminal-dock"
      data-variant={variant}
      className={cn(
        'bg-surface flex min-h-0 flex-col',
        page ? 'flex-1' : 'relative shrink-0 border-t',
        !visible && 'hidden',
      )}
      style={page ? undefined : { height: clampDockHeight(height, window.innerHeight) }}
    >
      {!page && <ResizeHandle />}
      {page && (
        <div className="flex items-baseline gap-3 px-4 pt-4 pb-2">
          <h1 className="text-lg font-semibold">Terminal</h1>
          <p className="text-ink-3 text-xs">
            Sandbox shells, and scans streaming live. Tabs stay open while you move between pages.
          </p>
        </div>
      )}
      <div className="flex h-9 shrink-0 items-center gap-1 border-b pr-1 pl-2">
        <div
          role="tablist"
          aria-label="Terminals"
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
        >
          {tabs.map((tab) => (
            <DockTabButton
              key={tab.id}
              tab={tab}
              selected={tab.id === active?.id}
              onSelect={() => useTerminalDock.getState().setActive(arcId, tab.id)}
            />
          ))}
          {tabs.length === 0 && !page && !actions && (
            <span className="text-ink-3 flex items-center gap-1.5 px-1 text-xs">
              <SquareTerminal className="size-3.5" aria-hidden />
              Terminal
            </span>
          )}
        </div>
        {actions}
        {!page && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-xs" asChild>
                  <Link
                    to="/architectures/$architectureId/terminal"
                    params={{ architectureId: arcId }}
                    aria-label="Open the Terminal page"
                  >
                    <Maximize2 />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Full page</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setOpen(false)}
                  aria-label="Hide the terminal"
                >
                  <ChevronDown />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Hide <kbd className="font-mono">⌃`</kbd>
              </TooltipContent>
            </Tooltip>
          </>
        )}
      </div>
      <div className={cn('relative min-h-0 flex-1', page && 'px-4 pt-3 pb-4')}>
        {tabs.map((tab) => (
          <div
            key={tab.id}
            role="tabpanel"
            aria-label={tab.title}
            className={cn('h-full', tab.id !== active?.id && 'hidden')}
          >
            <div className="flex h-full min-h-0 flex-col">
              {tab.source.kind === 'shell' && shellBar?.(tab)}
              <div className="min-h-0 flex-1">
                <DockTerminal tab={tab} active={visible && tab.id === active?.id} rounded={page} />
              </div>
            </div>
          </div>
        ))}
        {tabs.length === 0 &&
          (page ? (
            <EmptyState
              icon={SquareTerminal}
              title="No terminals open"
              description="Scans stream here while they run, and sandbox shells open here."
              action={emptyAction}
              className="h-full"
            />
          ) : (
            <div className="text-ink-3 flex h-full flex-col items-center justify-center gap-2 text-xs">
              <p>No terminals open. Scans stream here while they run.</p>
              {emptyAction}
            </div>
          ))}
      </div>
    </section>
  )
}

function DockTabButton({
  tab,
  selected,
  onSelect,
}: {
  tab: DockTab
  selected: boolean
  onSelect: () => void
}) {
  const mode = modeFor(tab.source)
  const live = tab.status === 'open' && !isFinished(tab)
  return (
    <div
      className={cn(
        'group flex h-7 shrink-0 items-center rounded-sm text-xs',
        selected ? 'bg-sidebar-accent text-ink' : 'text-ink-2 hover:bg-sidebar-accent/60',
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        onClick={onSelect}
        className="flex h-full max-w-56 items-center gap-1.5 pr-1 pl-2 focus-visible:outline-2"
      >
        <span
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            live ? 'bg-diff-added animate-pulse' : statusDot(mode, tab.status),
          )}
          aria-hidden
        />
        <span className="truncate">{tab.title}</span>
        {tab.pinned && <Pin className="text-ink-3 size-3" aria-label="pinned" />}
      </button>
      {tab.source.kind !== 'shell' && (
        <button
          type="button"
          onClick={() => useTerminalDock.getState().togglePin(tab.id)}
          aria-label={tab.pinned ? `Unpin ${tab.title}` : `Pin ${tab.title}`}
          title={tab.pinned ? 'Unpin' : 'Keep open after it finishes'}
          className="text-ink-3 hover:text-ink hidden size-5 place-items-center rounded-sm group-hover:grid focus-visible:grid"
        >
          {tab.pinned ? <PinOff className="size-3" /> : <Pin className="size-3" />}
        </button>
      )}
      <button
        type="button"
        onClick={() => useTerminalDock.getState().closeTab(tab.id)}
        aria-label={`Close ${tab.title}`}
        title="Close"
        className="text-ink-3 hover:text-ink mr-1 grid size-5 place-items-center rounded-sm"
      >
        <X className="size-3" />
      </button>
    </div>
  )
}

function DockTerminal({
  tab,
  active,
  rounded,
}: {
  tab: DockTab
  active: boolean
  rounded: boolean
}) {
  const report = useTerminalDock((s) => s.report)
  const source = tab.source
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a tab's source never changes (it is the id)
  const getTicket = useCallback(() => ticketFor(source), [tab.id])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  const getReplay = useMemo(() => replayFor(source), [tab.id])
  return (
    <TerminalPanel
      ref={(handle) => {
        registerTerminal(tab.id, handle)
        return () => registerTerminal(tab.id, null)
      }}
      mode={modeFor(source)}
      getTicket={getTicket}
      getReplay={getReplay}
      title={tab.title}
      ariaLabel={tab.title}
      testId={`dock-terminal-${source.kind}`}
      active={active}
      releaseWhenDone={source.kind !== 'shell'}
      className={cn('h-full', !rounded && 'rounded-none')}
      onStatus={(status) => report(tab.id, { status })}
      onScanState={(scan) => report(tab.id, { scan })}
    />
  )
}

function ResizeHandle() {
  const setHeight = useUiPrefs((s) => s.setTerminalDockHeight)
  const start = useRef<{ y: number; h: number } | null>(null)
  const resize = (px: number) => setHeight(clampDockHeight(px, window.innerHeight))
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize the terminal"
      tabIndex={0}
      onPointerDown={(e: PointerEvent) => {
        start.current = {
          y: e.clientY,
          h: clampDockHeight(useUiPrefs.getState().terminalDockHeight, window.innerHeight),
        }
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e: PointerEvent) => {
        if (start.current) resize(start.current.h + (start.current.y - e.clientY))
      }}
      onPointerUp={() => (start.current = null)}
      onKeyDown={(e) => {
        const h = clampDockHeight(useUiPrefs.getState().terminalDockHeight, window.innerHeight)
        if (e.key === 'ArrowUp') resize(h + 16)
        if (e.key === 'ArrowDown') resize(h - 16)
      }}
      className={cn(
        'absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize',
        'hover:after:bg-border-strong focus-visible:after:bg-ring after:absolute after:inset-x-0 after:top-[3px] after:h-px focus-visible:outline-none',
      )}
    />
  )
}

/** Header button: shows/hides the dock; a dot when a terminal is live. */
export function DockToggle({ arcId }: { arcId: string }) {
  const open = useUiPrefs((s) => s.terminalDockOpen)
  const setOpen = useUiPrefs((s) => s.setTerminalDockOpen)
  const tabs = useArcTabs(arcId)
  const live = tabs.some((tab) => tab.status === 'open' && !isFinished(tab))
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative"
          aria-label={open ? 'Hide the terminal' : 'Show the terminal'}
          aria-pressed={open}
          onClick={() => setOpen(!open)}
        >
          <SquareTerminal />
          {live && (
            <span
              className="bg-diff-added absolute top-1 right-1 size-1.5 rounded-full"
              aria-hidden
            />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Terminal <kbd className="font-mono">⌃`</kbd>
      </TooltipContent>
    </Tooltip>
  )
}

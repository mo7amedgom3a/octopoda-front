import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eraser,
  PanelBottomOpen,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/shared/lib/utils'

import { statusDot, statusLabel, type TerminalMode } from '../lib/status'
import type { TerminalScanState, TerminalStatus } from '../lib/terminal-socket'

/** Status dot + words, shared by the toolbar and the dock tabs. */
export function TerminalStatusLine({
  mode,
  status,
  scan,
  detail,
  className,
}: {
  mode: TerminalMode
  status: TerminalStatus
  scan: TerminalScanState
  detail?: string
  className?: string
}) {
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)} role="status">
      <span className={cn('size-1.5 shrink-0 rounded-full', statusDot(mode, status))} aria-hidden />
      <span className="truncate">{statusLabel(mode, status, scan, detail)}</span>
    </span>
  )
}

function ToolButton({
  icon: Icon,
  label,
  onClick,
  pressed,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        'text-term-muted hover:text-term-fg grid size-6 place-items-center rounded-sm transition-colors hover:bg-white/10',
        'focus-visible:outline-ring focus-visible:outline-2',
        pressed && 'text-term-fg bg-white/10',
      )}
    >
      <Icon className="size-3.5" />
    </button>
  )
}

export function TerminalToolbar({
  mode,
  status,
  scan,
  detail,
  latency,
  finding,
  onFind,
  onCopy,
  onClear,
  onDownload,
  onPopOut,
}: {
  mode: TerminalMode
  status: TerminalStatus
  scan: TerminalScanState
  detail?: string
  latency: number | null
  finding: boolean
  onFind: () => void
  onCopy: () => void
  onClear?: () => void
  onDownload: () => void
  onPopOut?: () => void
}) {
  return (
    <div
      className="border-term-border text-2xs text-term-muted flex h-8 shrink-0 items-center gap-2 border-b pr-1 pl-3"
      role="toolbar"
      aria-label="Terminal"
    >
      <TerminalStatusLine mode={mode} status={status} scan={scan} detail={detail} />
      {latency !== null && <span className="tabular shrink-0">{latency} ms</span>}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <ToolButton icon={Search} label="Find" onClick={onFind} pressed={finding} />
        <ToolButton icon={Copy} label="Copy all" onClick={onCopy} />
        {onClear && <ToolButton icon={Eraser} label="Clear" onClick={onClear} />}
        <ToolButton icon={Download} label="Download log" onClick={onDownload} />
        {onPopOut && <ToolButton icon={PanelBottomOpen} label="Open in dock" onClick={onPopOut} />}
      </div>
    </div>
  )
}

/** Find bar: Enter = next, Shift+Enter = previous, Esc = close. */
export function TerminalFind({
  onNext,
  onPrevious,
  onClose,
}: {
  onNext: (query: string) => void
  onPrevious: (query: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  return (
    <div className="border-term-border flex h-8 shrink-0 items-center gap-1 border-b px-2">
      <Search className="text-term-muted size-3.5" aria-hidden />
      <input
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          if (e.target.value) onNext(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          if (e.key === 'Enter' && query) (e.shiftKey ? onPrevious : onNext)(query)
        }}
        placeholder="Find in output"
        aria-label="Find in terminal output"
        className="text-term-fg placeholder:text-term-muted min-w-0 flex-1 bg-transparent font-mono text-xs outline-none"
      />
      <ToolButton
        icon={ArrowUp}
        label="Previous match"
        onClick={() => query && onPrevious(query)}
      />
      <ToolButton icon={ArrowDown} label="Next match" onClick={() => query && onNext(query)} />
      <ToolButton icon={X} label="Close find" onClick={onClose} />
    </div>
  )
}

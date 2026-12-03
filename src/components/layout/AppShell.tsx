import { Link } from '@tanstack/react-router'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { ApiStatus } from './ApiStatus'

/**
 * Global frame (README §7): the sidebar on the left, then a 48px header over full-height content.
 * Pages render `Page`, the studio renders `StudioLayout`. Feature-owned pieces (sidebar content,
 * breadcrumbs, user menu, ⌘K) come in through slots.
 */
export function AppShell({
  sidebar,
  nav,
  actions,
  children,
}: {
  /** Left column, usually a `Sidebar`. */
  sidebar?: ReactNode
  /** Header left: breadcrumbs, or the studio header. */
  nav?: ReactNode
  /** Header right: ⌘K, user menu. */
  actions?: ReactNode
  children: ReactNode
}) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return (
    <HeaderSlotContext.Provider value={slot}>
      <div className="bg-canvas flex h-full">
        {sidebar}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="bg-surface flex h-12 shrink-0 items-center gap-3 border-b px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              {nav}
              <div ref={setSlot} className="contents" />
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <ApiStatus />
              {actions}
            </div>
          </header>
          <div className="min-h-0 flex-1">{children}</div>
        </div>
      </div>
    </HeaderSlotContext.Provider>
  )
}

const HeaderSlotContext = createContext<HTMLElement | null>(null)

/**
 * Render children into the app header, after `nav`. The studio uses it so the architecture header
 * shares the one 48px bar instead of adding a second row.
 */
export function HeaderPortal({ children }: { children: ReactNode }) {
  const slot = useContext(HeaderSlotContext)
  return slot ? createPortal(children, slot) : null
}

/** The Octopoda mark and wordmark, linking home. `compact` shows the mark only. */
export function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="bg-primary text-2xs text-primary-foreground grid size-6 shrink-0 place-items-center rounded-sm">
        O
      </span>
      {!compact && <span className="text-base">Octopoda</span>}
    </Link>
  )
}

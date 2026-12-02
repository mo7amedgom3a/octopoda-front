import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { ApiStatus } from './ApiStatus'

/**
 * Global frame: a 48px header over full-height content. Pages render `Page`, the studio renders
 * `StudioLayout`. Feature-owned pieces (org switcher, user menu, ⌘K) come in through slots.
 */
export function AppShell({
  nav,
  actions,
  children,
}: {
  /** After the wordmark: org switcher and breadcrumbs. */
  nav?: ReactNode
  /** Right side: ⌘K, user menu. */
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="bg-canvas flex h-full flex-col">
      <header className="bg-surface flex h-12 shrink-0 items-center gap-3 border-b px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="bg-primary text-2xs text-primary-foreground grid size-6 place-items-center rounded-sm">
            O
          </span>
          <span className="text-base">Octopoda</span>
        </Link>
        {nav && (
          <>
            <span className="text-ink-4">/</span>
            <div className="flex min-w-0 items-center gap-1">{nav}</div>
          </>
        )}
        <div className="ml-auto flex items-center gap-3">
          <ApiStatus />
          {actions}
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}

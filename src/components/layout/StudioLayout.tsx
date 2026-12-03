import { useCallback, useRef, type ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'
import { useUiPrefs } from '@/stores/ui-prefs.store'

import { HeaderPortal } from './AppShell'

/**
 * Studio frame (README §7): the header goes into the app header bar; then main (canvas / editor),
 * the right panel (320–420px, resizable, collapsible) and an optional bottom drawer (the terminal
 * dock). 13px base.
 * Navigation between studio pages lives in the app sidebar.
 */
export function StudioLayout({
  header,
  panel,
  drawer,
  fill = false,
  children,
}: {
  header: ReactNode
  panel?: ReactNode
  /** Bottom drawer (the terminal dock); it sizes and borders itself. */
  drawer?: ReactNode
  /** The drawer takes the whole column (the Terminal page); main stays mounted but hidden. */
  fill?: boolean
  children: ReactNode
}) {
  const width = useUiPrefs((s) => s.inspectorWidth)
  const open = useUiPrefs((s) => s.inspectorOpen)
  return (
    <div className="flex h-full min-h-0 flex-col text-sm">
      <HeaderPortal>{header}</HeaderPortal>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <main className={cn('relative min-h-0 flex-1', fill && 'hidden')}>{children}</main>
          {drawer}
        </div>
        {panel && open && (
          <>
            <PanelHandle />
            <aside style={{ width }} className="bg-surface flex min-h-0 shrink-0 flex-col">
              {panel}
            </aside>
          </>
        )}
      </div>
    </div>
  )
}

function PanelHandle() {
  const setWidth = useUiPrefs((s) => s.setInspectorWidth)
  const start = useRef<{ x: number; w: number } | null>(null)
  const onPointerDown = useCallback((e: React.PointerEvent) => {
    start.current = { x: e.clientX, w: useUiPrefs.getState().inspectorWidth }
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }, [])
  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (start.current) setWidth(start.current.w + (start.current.x - e.clientX))
    },
    [setWidth],
  )
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panel"
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (start.current = null)}
      onKeyDown={(e) => {
        const w = useUiPrefs.getState().inspectorWidth
        if (e.key === 'ArrowLeft') setWidth(w + 16)
        if (e.key === 'ArrowRight') setWidth(w - 16)
      }}
      className={cn(
        'bg-border relative w-px shrink-0 cursor-col-resize after:absolute after:inset-y-0 after:-left-1 after:w-2',
        'hover:bg-border-strong focus-visible:bg-ring focus-visible:outline-none',
      )}
    />
  )
}

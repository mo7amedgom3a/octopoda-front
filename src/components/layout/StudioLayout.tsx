import { useCallback, useRef, type ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'
import { useUiPrefs } from '@/stores/ui-prefs.store'

/**
 * Studio frame (README §7): header row, 48px nav rail, main (canvas / editor),
 * right panel (320–420px, resizable, collapsible) and an optional bottom drawer. 13px base.
 */
export function StudioLayout({
  header,
  rail,
  panel,
  drawer,
  children,
}: {
  header: ReactNode
  rail: ReactNode
  panel?: ReactNode
  drawer?: ReactNode
  children: ReactNode
}) {
  const width = useUiPrefs((s) => s.inspectorWidth)
  const open = useUiPrefs((s) => s.inspectorOpen)
  return (
    <div className="flex h-full min-h-0 flex-col text-sm">
      <div className="bg-surface flex h-10 shrink-0 items-center gap-3 border-b px-3">{header}</div>
      <div className="flex min-h-0 flex-1">
        <nav className="bg-sidebar flex w-12 shrink-0 flex-col items-center gap-1 border-r py-2">
          {rail}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="relative min-h-0 flex-1">{children}</main>
          {drawer && (
            <div className="bg-surface max-h-[40%] shrink-0 overflow-auto border-t">{drawer}</div>
          )}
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

/** One icon button in the studio rail. */
export function RailItem({
  icon: Icon,
  label,
  active,
  ...rest
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  active?: boolean
} & React.ComponentProps<'span'>) {
  return (
    <span
      {...rest}
      className={cn(
        'text-ink-3 hover:bg-muted hover:text-ink grid size-8 place-items-center rounded-sm transition-colors',
        active && 'bg-muted text-ink',
        rest.className,
      )}
    >
      <Icon className="size-4" />
      <span className="sr-only">{label}</span>
    </span>
  )
}

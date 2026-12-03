import { PanelLeft } from 'lucide-react'
import { type ComponentType, type ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import { CollapsedContext, useSidebarCollapsed } from './sidebar-context'

/**
 * App sidebar (README §7): 232px with labels, or a 48px icon rail when collapsed (canvas routes).
 * Content comes in through slots so features own what it lists.
 */
export function Sidebar({
  collapsed,
  onToggle,
  header,
  footer,
  children,
}: {
  collapsed: boolean
  onToggle: () => void
  header?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <CollapsedContext.Provider value={collapsed}>
      <nav
        aria-label="Main"
        data-collapsed={collapsed || undefined}
        className={cn(
          'bg-sidebar text-sidebar-foreground flex h-full shrink-0 flex-col border-r text-sm transition-[width] duration-150',
          collapsed ? 'w-12' : 'w-58',
        )}
      >
        <div
          className={cn(
            'flex h-12 shrink-0 items-center gap-2 border-b',
            collapsed ? 'justify-center px-0' : 'px-3',
          )}
        >
          {!collapsed && <div className="flex min-w-0 flex-1 items-center gap-2">{header}</div>}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onToggle}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-expanded={!collapsed}
              >
                <PanelLeft />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {collapsed ? 'Expand' : 'Collapse'} <kbd className="font-mono">⌘B</kbd>
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-3">{children}</div>
        {footer && (
          <div
            className={cn(
              'flex shrink-0 items-center gap-2 border-t py-2',
              collapsed ? 'flex-col px-0' : 'px-3',
            )}
          >
            {footer}
          </div>
        )}
      </nav>
    </CollapsedContext.Provider>
  )
}

/** A labelled group of items. The label hides when collapsed. */
export function SidebarGroup({ label, children }: { label?: string; children: ReactNode }) {
  const collapsed = useSidebarCollapsed()
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex flex-col gap-0.5', collapsed ? 'items-center px-0' : 'px-2')}
    >
      {label && !collapsed && (
        <div className="text-2xs text-ink-3 px-2 pb-1 font-medium tracking-[0.3px] uppercase">
          {label}
        </div>
      )}
      {children}
    </div>
  )
}

/**
 * One row: icon + label + optional count. Render it inside a router `<Link>` (it is a span, so the
 * link stays the focusable element). Collapsed rows show the label as a tooltip.
 */
export function SidebarItem({
  icon: Icon,
  label,
  active,
  count,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  active?: boolean
  count?: number
}) {
  const collapsed = useSidebarCollapsed()
  const row = (
    <span
      className={cn(
        'text-ink-2 hover:bg-sidebar-accent hover:text-ink relative flex items-center rounded-sm transition-colors',
        collapsed ? 'size-8 justify-center' : 'h-8 gap-2.5 px-2',
        active && 'bg-sidebar-accent text-ink font-medium',
      )}
    >
      <Icon className="size-4 shrink-0" />
      {collapsed ? (
        <span className="sr-only">{label}</span>
      ) : (
        <span className="flex-1 truncate">{label}</span>
      )}
      {count !== undefined && count > 0 && (
        <span
          className={cn(
            'bg-surface text-2xs tabular text-ink-2 rounded-full border px-1.5 leading-4',
            collapsed && 'absolute -top-1 -right-1 px-1',
          )}
        >
          {count}
        </span>
      )}
    </span>
  )
  if (!collapsed) return row
  return (
    <Tooltip>
      <TooltipTrigger asChild>{row}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

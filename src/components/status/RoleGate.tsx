import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'

import { type Action, MIN_ROLE, usePermission } from '@/shared/auth/permissions'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

/**
 * Hide or disable an action the person's role can't perform (backlog §6). The server still decides;
 * this only keeps the UI honest. `mode="disable"` keeps the control visible with a tooltip.
 */
export function RoleGate({
  action,
  mode = 'disable',
  children,
  fallback = null,
}: {
  action: Action
  mode?: 'hide' | 'disable'
  children: ReactElement<{ disabled?: boolean }>
  fallback?: ReactNode
}) {
  const allowed = usePermission(action)
  if (allowed) return children
  if (mode === 'hide' || !isValidElement(children)) return fallback
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* span: disabled buttons don't fire pointer events, so the tooltip needs a wrapper */}
        <span tabIndex={0} className="inline-flex">
          {cloneElement(children, { disabled: true })}
        </span>
      </TooltipTrigger>
      <TooltipContent>Needs the {MIN_ROLE[action]} role</TooltipContent>
    </Tooltip>
  )
}

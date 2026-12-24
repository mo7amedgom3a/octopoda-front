import { Handle, Position } from '@xyflow/react'

import { cn } from '@/shared/lib/utils'

import { SIDES, type Side } from '../collisions'

const HANDLE =
  'border-surface! bg-ink-3! size-2.5! opacity-0 transition-opacity group-hover:opacity-100'

const POSITION: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}

/**
 * One handle on every side. The canvas runs in loose connection mode, so each handle both starts
 * and ends a connection: an edge can leave or arrive on any side. Edges pick the facing sides
 * (`sidesFor`), so the ids are the side names.
 */
export function NodeHandles({
  isConnectable = false,
  hidden = false,
}: {
  isConnectable?: boolean
  hidden?: boolean
}) {
  const className = cn(HANDLE, hidden && 'opacity-0! pointer-events-none!')
  return (
    <>
      {SIDES.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={POSITION[side]}
          isConnectable={isConnectable}
          className={className}
          data-side={side}
        />
      ))}
    </>
  )
}

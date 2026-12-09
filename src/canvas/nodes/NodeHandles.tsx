import { Handle, Position } from '@xyflow/react'

import { cn } from '@/shared/lib/utils'

const HANDLE =
  'border-surface! bg-ink-3! size-2.5! opacity-0 transition-opacity group-hover:opacity-100'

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
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={isConnectable}
        className={className}
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
        className={className}
      />
    </>
  )
}

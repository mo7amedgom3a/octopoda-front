import { type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import { cn } from '@/shared/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import type { CanvasNode } from '../model'
import { useCanvasUi } from '../ui-store'
import { ResourceCard } from './cards'
import { InlineName } from './InlineName'
import { NodeHandles } from './NodeHandles'

/** A resource on the studio canvas: the card plus rename, handles and drop feedback. */
export const ResourceNode = memo(function ResourceNode({
  id,
  data,
  selected,
  isConnectable,
}: NodeProps<CanvasNode>) {
  // Something dragged from the palette over this node: it can't hold components.
  const drop = useCanvasUi((s) => (s.drop?.id === id ? s.drop : null))
  return (
    <Tooltip open={drop?.state === 'invalid' && Boolean(drop.reason)}>
      <TooltipTrigger asChild>
        <ResourceCard
          data={data}
          selected={selected}
          frameClassName={cn(
            drop?.state === 'invalid' && 'border-(--drop-invalid) ring-2 ring-(--drop-invalid)/30',
          )}
          name={
            <InlineName
              id={id}
              name={data.name}
              editable={isConnectable}
              className={cn('block text-sm font-medium', data.diff === 'removed' && 'line-through')}
            />
          }
        >
          <NodeHandles isConnectable={isConnectable} />
        </ResourceCard>
      </TooltipTrigger>
      <TooltipContent side="top">{drop?.reason}</TooltipContent>
    </Tooltip>
  )
})

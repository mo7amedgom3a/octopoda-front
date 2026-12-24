import { type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import { cn } from '@/shared/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import type { CanvasNode } from '../model'
import { useCanvasUi } from '../ui-store'
import { ContainerFrame } from './cards'
import { InlineName } from './InlineName'
import { NodeHandles } from './NodeHandles'

/** VPC, subnet… on the studio canvas: the frame plus rename and a green/red ring while something is dragged over. */
export const ContainerNode = memo(function ContainerNode({
  id,
  data,
  selected,
  isConnectable,
}: NodeProps<CanvasNode>) {
  const drop = useCanvasUi((s) => (s.drop?.id === id ? s.drop : null))
  return (
    <Tooltip open={drop?.state === 'invalid' && Boolean(drop.reason)}>
      <TooltipTrigger asChild>
        <ContainerFrame
          data={data}
          selected={selected}
          frameClassName={cn(
            drop?.state === 'ok' && 'border-(--drop-ok) ring-2 ring-(--drop-ok)/30',
            drop?.state === 'invalid' && 'border-(--drop-invalid) ring-2 ring-(--drop-invalid)/30',
          )}
          name={
            <InlineName
              id={id}
              name={data.name}
              editable={isConnectable}
              className="text-sm font-medium"
            />
          }
          hint={
            data.collapsed || data.folded ? (
              <p
                className="text-ink-3 text-2xs pointer-events-none absolute top-3 right-3"
                data-testid={`folded-${data.name}`}
              >
                {data.collapsed ? 'Collapsed' : 'Hidden'} · {data.folded} inside
              </p>
            ) : (
              data.childCount === 0 &&
              !data.diff && (
                <p className="text-ink-4 pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-xs">
                  Drop components here
                </p>
              )
            )
          }
        >
          <NodeHandles isConnectable={isConnectable} />
        </ContainerFrame>
      </TooltipTrigger>
      <TooltipContent side="top">{drop?.reason}</TooltipContent>
    </Tooltip>
  )
})

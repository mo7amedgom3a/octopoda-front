/**
 * Read-only node types: the same cards as the studio, with no store, API or editing. For
 * renderers outside the studio (the landing page, static previews). Edges still need handles to
 * attach, so they are present but hidden.
 */
import { Handle, type NodeProps, Position } from '@xyflow/react'
import { memo } from 'react'

import type { CanvasNode } from '../model'
import { ContainerFrame, ResourceCard } from './cards'

const HIDDEN = 'opacity-0! pointer-events-none!'

export const StaticResource = memo(function StaticResource({
  data,
  selected,
}: NodeProps<CanvasNode>) {
  return (
    <ResourceCard data={data} selected={selected}>
      <Handle type="target" position={Position.Left} isConnectable={false} className={HIDDEN} />
      <Handle type="source" position={Position.Right} isConnectable={false} className={HIDDEN} />
    </ResourceCard>
  )
})

export const StaticContainer = memo(function StaticContainer({
  data,
  selected,
}: NodeProps<CanvasNode>) {
  return <ContainerFrame data={data} selected={selected} />
})

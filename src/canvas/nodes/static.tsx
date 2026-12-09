/**
 * Read-only node types: the same cards as the studio, with no store, API or editing. For
 * renderers outside the studio (the landing page, static previews). Edges still need handles to
 * attach, so they are present but hidden.
 */
import { type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import type { CanvasNode } from '../model'
import { ContainerFrame, ResourceCard } from './cards'
import { NodeHandles } from './NodeHandles'

export const StaticResource = memo(function StaticResource({
  data,
  selected,
}: NodeProps<CanvasNode>) {
  return (
    <ResourceCard data={data} selected={selected}>
      <NodeHandles hidden />
    </ResourceCard>
  )
})

export const StaticContainer = memo(function StaticContainer({
  data,
  selected,
}: NodeProps<CanvasNode>) {
  return (
    <ContainerFrame data={data} selected={selected}>
      <NodeHandles hidden />
    </ContainerFrame>
  )
})

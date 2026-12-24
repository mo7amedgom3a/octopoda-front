import { type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import { cn } from '@/shared/lib/utils'

import { frameLabel } from '../layout/frames'
import type { BoardNodeData, DecorNode, ZoneNodeData } from '../model'

/** Zone tints: where requests enter, what runs them, where data lives, and the side rails. */
const TONE: Record<string, string> = {
  edge: 'var(--zone-edge)',
  ingress: 'var(--zone-edge)',
  gateways: 'var(--zone-edge)',
  public: 'var(--zone-edge)',
  network: 'var(--zone-network)',
  resources: 'var(--zone-network)',
  compute: 'var(--zone-compute)',
  private: 'var(--zone-compute)',
  integration: 'var(--zone-integration)',
  data: 'var(--zone-data)',
  security: 'var(--zone-rail)',
  ops: 'var(--zone-rail)',
  routing: 'var(--zone-rail)',
  other: 'var(--zone-rail)',
}

/** A zone band of an organized layout: a soft tint with its title, behind the level's nodes. */
export const ZoneNode = memo(function ZoneNode({ data }: NodeProps<DecorNode>) {
  const zone = data as ZoneNodeData
  return (
    <div
      className="rounded-container h-full w-full border border-dashed"
      style={{
        background: `color-mix(in oklab, ${TONE[zone.key] ?? TONE.other} 9%, transparent)`,
        borderColor: `color-mix(in oklab, ${TONE[zone.key] ?? TONE.other} 35%, transparent)`,
      }}
      data-testid={`zone-${zone.key}`}
    >
      <span className="text-2xs text-ink-3 absolute -top-4 left-1 font-medium tracking-wide uppercase">
        {zone.title}
      </span>
    </div>
  )
})

/** The board: the area an export covers, labelled with the frame it was sized for. */
export const BoardNode = memo(function BoardNode({ data }: NodeProps<DecorNode>) {
  const board = data as BoardNodeData
  const label = frameLabel(board.frame)
  return (
    <div
      className={cn('border-ink-4/40 h-full w-full rounded-md border-2 border-dashed')}
      data-testid="layout-board"
    >
      <span className="text-2xs text-ink-4 tabular absolute -top-5 right-0">
        {label} · {Math.round(board.width)} × {Math.round(board.height)}
      </span>
    </div>
  )
})

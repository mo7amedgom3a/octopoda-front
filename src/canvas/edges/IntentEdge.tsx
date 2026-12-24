import { BaseEdge, EdgeLabelRenderer, type EdgeProps, getSmoothStepPath } from '@xyflow/react'
import { memo } from 'react'

import { useCanvasUi } from '../ui-store'
import { cn } from '@/shared/lib/utils'

import type { CanvasEdge } from '../model'
import { intentFamily, intentLabel } from '../rules'

const DASH: Record<string, string | undefined> = {
  data: undefined,
  event: 'var(--edge-dash-event)',
  route: undefined,
  security: 'var(--edge-dash-security)',
}

/** A connection: dash pattern by intent family, arrow at the target, intent label on hover/select. */
export const IntentEdge = memo(function IntentEdge(props: EdgeProps<CanvasEdge>) {
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    selected,
    data,
    markerEnd,
  } = props
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 10,
  })
  const intent = data?.intent ?? ''
  const hovered = useCanvasUi((s) => s.hoverEdge === id)
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={16}
        style={{
          stroke: data?.diff
            ? `var(--diff-${data.diff})`
            : selected
              ? 'var(--edge-selected)'
              : 'var(--edge)',
          strokeWidth: selected || data?.diff ? 2 : 1.5,
          strokeDasharray:
            data?.diff === 'added' ? '6 4' : data?.folded ? '2 4' : DASH[intentFamily(intent)],
          opacity:
            data?.pending || data?.diff === 'removed' || data?.folded
              ? 'var(--diff-ghost-opacity)'
              : undefined,
        }}
      />
      {intent && (
        <EdgeLabelRenderer>
          <span
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            className={cn(
              'nodrag nopan bg-surface text-2xs text-ink-2 pointer-events-none absolute rounded-full border px-1.5 font-mono',
              'opacity-0 transition-opacity duration-(--duration-fast)',
              (selected || hovered || data?.diff) && 'opacity-100',
            )}
          >
            {intentLabel(intent)}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  )
})

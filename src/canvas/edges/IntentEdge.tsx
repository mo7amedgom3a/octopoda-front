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

/** Labels sit over the lines (edges are drawn at 2000, see `edgeOf`). */
const LABEL_Z = 2001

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
            data?.diff === 'added'
              ? '6 4'
              : data?.folded
                ? '2 4'
                : data?.derived
                  ? '5 4'
                  : DASH[intentFamily(intent)],
          opacity:
            data?.pending || data?.diff === 'removed' || data?.folded
              ? 'var(--diff-ghost-opacity)'
              : undefined,
        }}
      />
      {data?.step != null && (
        <EdgeLabelRenderer>
          <span
            data-testid="edge-step"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              opacity: selected || hovered ? 0 : 1,
              zIndex: LABEL_Z,
            }}
            className="nodrag nopan bg-surface text-2xs text-ink tabular pointer-events-none absolute grid size-5 place-items-center rounded-full border font-medium"
          >
            {data.step}
          </span>
        </EdgeLabelRenderer>
      )}
      {intent && (
        <EdgeLabelRenderer>
          <span
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              zIndex: LABEL_Z,
            }}
            className={cn(
              'nodrag nopan bg-surface text-2xs text-ink-2 pointer-events-none absolute rounded-full border px-1.5 font-mono',
              'opacity-0 transition-opacity duration-(--duration-fast)',
              (selected || hovered || data?.diff) && 'opacity-100',
            )}
          >
            {data?.step != null && `${data.step} · `}
            {intentLabel(intent)}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  )
})

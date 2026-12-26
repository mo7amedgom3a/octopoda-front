import { BaseEdge, EdgeLabelRenderer, type EdgeProps, getSmoothStepPath } from '@xyflow/react'
import { memo } from 'react'

import { useCanvasUi } from '../ui-store'
import { cn } from '@/shared/lib/utils'

import { halfway, rounded } from '../drawing/geometry'
import type { CanvasEdge } from '../model'
import type { Point } from '../routing'
import { intentFamily, intentLabel } from '../rules'

const DASH: Record<string, string | undefined> = {
  data: undefined,
  event: 'var(--edge-dash-event)',
  route: undefined,
  security: 'var(--edge-dash-security)',
}

/** How far a handle's middle may be from the border it sits on. */
const NEAR = 8

/** The worked-out way, while both ends are still where it was made for (not while one is dragged). */
function along(
  route: readonly Point[] | undefined,
  from: { x: number; y: number },
  to: { x: number; y: number },
): [string, number, number] | null {
  const first = route?.[0]
  const last = route?.at(-1)
  if (!route || !first || !last) return null
  const near = (p: Point, q: { x: number; y: number }) =>
    Math.abs(p[0] - q.x) <= NEAR && Math.abs(p[1] - q.y) <= NEAR
  if (!near(first, from) || !near(last, to)) return null
  const points = route.map(([x, y]) => ({ x, y }))
  const label = halfway(points)
  return [rounded(points), label.x, label.y]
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
  const [path, labelX, labelY] =
    along(data?.route, { x: sourceX, y: sourceY }, { x: targetX, y: targetY }) ??
    getSmoothStepPath({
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

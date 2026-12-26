import { NodeResizer, type NodeProps, useReactFlow } from '@xyflow/react'
import { ImageOff } from 'lucide-react'
import { memo, useState } from 'react'

import { cn } from '@/shared/lib/utils'

import { DiffMark } from '../nodes/DiffMark'
import { NodeHandles } from '../nodes/NodeHandles'
import {
  type DrawingItem,
  MAX_TEXT,
  placeItem,
  type ShapeKind,
  styleOf,
  updateItems,
} from './document'
import { DrawingText } from './DrawingText'
import type { DrawingNodeType } from './flow'
import { componentRects, useDrawing } from './store'
import { dashOf, fillOf, lineOf, oneColour, strokeOf, textOf } from './tones'

const DIFF_RING = {
  added: 'border-dashed border-diff-added',
  changed: 'border-diff-changed',
  removed: 'border-diff-removed',
} as const

/** An icon, a text or a shape on the canvas. It is a picture: the architecture never sees it. */
export const DrawingNode = memo(function DrawingNode({
  id,
  data,
  selected,
  isConnectable,
  width = data.item.width,
  height = data.item.height,
}: NodeProps<DrawingNodeType>) {
  const { item, diff } = data
  const style = styleOf(item)
  const editing = useDrawing((s) => s.editing === id)
  const alone = useDrawing((s) => s.selection.length === 1)
  const [turning, setTurning] = useState<number | null>(null)
  const edit = (change: (i: DrawingItem) => DrawingItem) =>
    useDrawing.getState().edit((doc) => updateItems(doc, new Set([id]), change))
  const handles = selected && alone && isConnectable && !item.locked && !editing
  const words = {
    color: textOf(style.text),
    fontSize: style.fontSize,
    fontWeight: style.bold ? 600 : 400,
    textAlign: style.align,
    lineHeight: 1.3,
  } as const
  const text = editing ? (
    <DrawingText
      value={item.text ?? ''}
      max={MAX_TEXT}
      label="Text"
      className="w-full"
      style={words}
      onDone={(value) => {
        useDrawing.getState().setEditing(null)
        if (value !== null) edit((i) => ({ ...i, text: value }))
      }}
    />
  ) : (
    item.text && (
      <span className="octo-words w-full break-words whitespace-pre-wrap" style={words}>
        {item.text}
      </span>
    )
  )
  return (
    <div
      data-testid={`drawing-${item.type}`}
      data-locked={item.locked || undefined}
      className={cn('group relative h-full w-full', diff === 'removed' && 'opacity-40')}
      onDoubleClick={() => {
        if (isConnectable && !item.locked) useDrawing.getState().setEditing(id)
      }}
    >
      <div
        className="h-full w-full"
        style={{ transform: `rotate(${turning ?? item.rotation ?? 0}deg)` }}
      >
        {item.type === 'icon' ? (
          <>
            <Icon name={item.icon ?? ''} color={lineOf(style.stroke)} />
            {text && (
              <div className="absolute top-full left-1/2 mt-1 flex w-40 -translate-x-1/2">
                {text}
              </div>
            )}
          </>
        ) : (
          <>
            {item.type === 'shape' && (
              <Shape
                kind={item.shape ?? 'rectangle'}
                width={width}
                height={height}
                fill={fillOf(style.fill)}
                stroke={strokeOf(style.stroke)}
                dash={dashOf(style.line)}
              />
            )}
            <div
              className={cn(
                'absolute inset-0 flex items-center',
                item.type === 'shape' && 'p-2',
                item.shape === 'diamond' && 'px-[20%]',
              )}
            >
              {text}
            </div>
          </>
        )}
      </div>
      {diff && (
        <div
          className={cn(
            'pointer-events-none absolute -inset-1.5 rounded-md border',
            DIFF_RING[diff],
          )}
        >
          <DiffMark diff={diff} className="-top-6 right-0" />
        </div>
      )}
      {selected && (
        <div
          data-export="off"
          className="pointer-events-none absolute -inset-0.5 rounded-sm border border-(--edge-selected)"
        />
      )}
      {handles && (
        <>
          <NodeResizer
            minWidth={16}
            minHeight={16}
            keepAspectRatio={item.type === 'icon'}
            lineClassName="border-transparent!"
            handleClassName="size-2! rounded-xs! border-(--edge-selected)! bg-surface!"
            onResizeEnd={(_, box) =>
              edit((i) =>
                placeItem(
                  { ...i, width: Math.round(box.width), height: Math.round(box.height) },
                  box,
                  componentRects(),
                ),
              )
            }
          />
          <TurnHandle
            center={{ x: width / 2, y: height / 2 }}
            onTurn={setTurning}
            onDone={(rotation) => {
              setTurning(null)
              if (rotation !== null) edit((i) => ({ ...i, rotation }))
            }}
          />
        </>
      )}
      <NodeHandles isConnectable={isConnectable && !editing} hidden={!isConnectable} />
    </div>
  )
})

/** Drag to turn, in steps of 15° (Shift: any angle). */
function TurnHandle({
  center,
  onTurn,
  onDone,
}: {
  center: { x: number; y: number }
  onTurn: (degrees: number) => void
  onDone: (degrees: number | null) => void
}) {
  const rf = useReactFlow()
  const degrees = (e: React.PointerEvent<HTMLElement>) => {
    const node = e.currentTarget.closest('.react-flow__node')?.getAttribute('data-id')
    const at = node ? rf.getInternalNode(node)?.internals.positionAbsolute : undefined
    if (!at) return 0
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false })
    const raw = (Math.atan2(p.y - at.y - center.y, p.x - at.x - center.x) * 180) / Math.PI + 90
    const turned = e.shiftKey ? Math.round(raw) : Math.round(raw / 15) * 15
    return ((turned % 360) + 360) % 360
  }
  return (
    <button
      type="button"
      aria-label="Rotate"
      tabIndex={-1}
      data-export="off"
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onTurn(degrees(e))
      }}
      onPointerUp={(e) => onDone(degrees(e))}
      onPointerCancel={() => onDone(null)}
      className="nodrag nopan bg-surface absolute -top-6 left-1/2 size-3 -translate-x-1/2 cursor-grab rounded-full border border-(--edge-selected)"
    />
  )
}

/** An icon in one colour takes the item's; AWS service icons keep their own. */
function Icon({ name, color }: { name: string; color: string }) {
  const url = useDrawing((s) => s.icons[name])
  const [broken, setBroken] = useState<string | null>(null)
  if (!url || broken === url) {
    return (
      <span
        role="img"
        aria-label={`Icon not available: ${name}`}
        title={`Icon not available: ${name}`}
        className="border-ink-4 text-ink-3 grid h-full w-full place-items-center rounded-sm border border-dashed"
      >
        <ImageOff className="size-1/2" />
      </span>
    )
  }
  const mono = oneColour(name, url)
  const mask = `url("${url}") center / contain no-repeat`
  return (
    <span className="relative block h-full w-full">
      {mono && (
        <span
          className="absolute inset-0"
          style={{ backgroundColor: color, mask, WebkitMask: mask }}
        />
      )}
      <img
        src={url}
        alt={name.split('/').at(-1)?.replaceAll('-', ' ') ?? ''}
        draggable={false}
        onError={() => setBroken(url)}
        data-export={mono ? 'off' : undefined}
        className={cn('h-full w-full object-contain', mono && 'opacity-0')}
      />
    </span>
  )
}

function Shape({
  kind,
  width: w,
  height: h,
  fill,
  stroke,
  dash,
}: {
  kind: ShapeKind
  width: number
  height: number
  fill: string
  stroke: string
  dash?: string
}) {
  const paint = { fill, stroke, strokeWidth: 1.5, strokeDasharray: dash }
  const fold = Math.min(16, w / 3, h / 3)
  return (
    <svg className="absolute inset-0 overflow-visible" width={w} height={h} aria-hidden>
      {kind === 'ellipse' ? (
        <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} style={paint} />
      ) : kind === 'diamond' ? (
        <polygon points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`} style={paint} />
      ) : kind === 'note' ? (
        <>
          <path d={`M0 0 H${w - fold} L${w} ${fold} V${h} H0 Z`} style={paint} />
          <path d={`M${w - fold} 0 V${fold} H${w}`} style={{ ...paint, fill: 'none' }} />
        </>
      ) : (
        <rect width={w} height={h} rx={kind === 'rounded' ? 12 : 2} style={paint} />
      )}
      <rect
        className="octo-edge"
        width={w}
        height={h}
        style={{ fill: 'none', stroke: 'transparent', strokeWidth: 12 }}
      />
    </svg>
  )
}

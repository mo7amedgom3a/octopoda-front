import { useNodes, useReactFlow, ViewportPortal } from '@xyflow/react'
import { memo, useMemo, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'

import { useGraphStore } from '@/stores/graph'

import type { Rect } from '../collisions'
import { titleOf } from '../routing'
import {
  type ConnectorEnd,
  type Drawing,
  type DrawingConnector,
  MAX_LABEL,
  MAX_WAYPOINTS,
  updateConnectors,
} from './document'
import { DrawingText } from './DrawingText'
import { lineLayer } from './flow'
import {
  type Blocks,
  endAt,
  type Guides,
  type Laid,
  layLine,
  linePath,
  newBends,
  type Thing,
} from './geometry'
import { addLine, newLine } from './lines'
import type { DrawnDiff } from './preview'
import { useDrawing } from './store'
import { dashOf, lineOf } from './tones'

type Point = { x: number; y: number }

/** What React Flow draws now (mid-drag too), as things a line can be attached to. */
function useThings(): { rects: Map<string, Rect>; things: Thing[]; blocks: Blocks } {
  const nodes = useNodes()
  const rf = useReactFlow()
  return useMemo(() => {
    const rects = new Map<string, Rect>()
    const things: (Thing & { z: number })[] = []
    const cards: { id: string; rect: Rect }[] = []
    const titles: Rect[] = []
    for (const node of nodes) {
      if (node.type !== 'drawing' && node.type !== 'resource' && node.type !== 'container') continue
      const at = rf.getInternalNode(node.id)?.internals.positionAbsolute ?? node.position
      const rect = { ...at, width: node.width ?? 0, height: node.height ?? 0 }
      rects.set(node.id, rect)
      const z = node.zIndex ?? 0
      if (node.type === 'container' && !node.data.collapsed) titles.push(titleOf(rect))
      else if (z >= 0) cards.push({ id: node.id, rect })
      things.push({ id: node.id, rect, frame: node.type === 'container' || z < 0, z })
    }
    things.sort((a, b) => a.z - b.z)
    return { rects, things, blocks: { cards, titles } }
  }, [nodes, rf])
}

/**
 * The drawn lines, over (or behind) the diagram, with their handles; and the overlay that draws a
 * new one. They are not React Flow edges: nothing about them reaches the connection rules.
 */
export function DrawingLines({
  doc,
  editable,
  guides,
  diff,
}: {
  doc: Drawing
  /** In a preview: what the draft does to each line. */
  diff?: ReadonlyMap<string, DrawnDiff>
  editable: boolean
  guides: Guides | null
}) {
  const rf = useReactFlow()
  const { rects, things, blocks } = useThings()
  const selection = useDrawing((s) => s.selection)
  const tool = useDrawing((s) => s.tool)
  const editing = useDrawing((s) => s.editing)
  /** The line being drawn or changed by the pointer. */
  const [live, setLive] = useState<DrawingConnector | null>(null)
  const drawingLine = editable && tool === 'line'
  useHotkeys('escape', () => useDrawing.getState().setTool('select'), { enabled: drawingLine })

  const at = (e: React.PointerEvent): Point =>
    rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false })
  const commit = () => {
    const line = live
    setLive(null)
    if (!line) return
    useDrawing.getState().edit((d) => updateConnectors(d, new Set([line.id]), () => line))
  }
  const lines = live
    ? doc.connectors.some((c) => c.id === live.id)
      ? doc.connectors.map((c) => (c.id === live.id ? live : c))
      : [...doc.connectors, live]
    : doc.connectors
  const only = selection.length === 1 ? selection[0] : null
  const target = live && [live.source, live.target].map((e) => e.item ?? e.component)

  return (
    <>
      <ViewportPortal>
        {lines.map((line) => {
          const { source, target: end, way } = layLine(line, rects, blocks)
          return (
            <Line
              key={line.id}
              line={line}
              sx={source.x}
              sy={source.y}
              sside={source.side}
              tx={end.x}
              ty={end.y}
              tside={end.side}
              way={way && JSON.stringify(way)}
              editable={editable && !drawingLine}
              selected={selection.includes(line.id)}
              editing={editing === line.id}
              diff={diff?.get(line.id)}
            />
          )
        })}
        {editable &&
          lines
            .filter((l) => l.id === only)
            .map((line) => (
              <Handles
                key={line.id}
                line={line}
                laid={layLine(line, rects, blocks)}
                onMove={(change, e) => {
                  const p = at(e)
                  setLive(change(p, endAt(p, things)))
                }}
                onDone={commit}
                onCancel={() => setLive(null)}
              />
            ))}
        {target?.map((id, i) => {
          const r = id ? rects.get(id) : undefined
          return (
            r && (
              <div
                key={i}
                className="pointer-events-none absolute rounded-md ring-2 ring-(--edge-selected)/50"
                style={{
                  transform: `translate(${r.x - 2}px, ${r.y - 2}px)`,
                  width: r.width + 4,
                  height: r.height + 4,
                  zIndex: 90_000,
                }}
              />
            )
          )
        })}
        {guides && <GuideLines guides={guides} />}
      </ViewportPortal>
      {drawingLine && (
        <div
          data-testid="draw-line-overlay"
          className="absolute inset-0 z-[4] cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            const start = endAt(at(e), things)
            setLive(newLine(start, start))
          }}
          onPointerMove={(e) => {
            if (live) setLive({ ...live, target: endAt(at(e), things) })
          }}
          onPointerUp={() => {
            const line = live
            setLive(null)
            if (!line) return
            const { source: a, target: b } = line
            const same =
              (a.item ?? a.component) && (a.item ?? a.component) === (b.item ?? b.component)
            // A click, or a line from a thing to itself: keep the tool, draw nothing.
            if (same || Math.hypot(a.x - b.x, a.y - b.y) < 8) return
            addLine(line)
          }}
          onPointerCancel={() => setLive(null)}
        />
      )}
    </>
  )
}

const Line = memo(function Line({
  line,
  sx,
  sy,
  sside,
  tx,
  ty,
  tside,
  way,
  editable,
  selected,
  editing,
  diff,
}: {
  line: DrawingConnector
  sx: number
  sy: number
  sside: 'top' | 'right' | 'bottom' | 'left'
  tx: number
  ty: number
  tside: 'top' | 'right' | 'bottom' | 'left'
  /** The worked-out points, as text: the line is drawn again only when they change. */
  way?: string
  editable: boolean
  selected: boolean
  editing: boolean
  diff?: DrawnDiff
}) {
  const source = { x: sx, y: sy, side: sside }
  const target = { x: tx, y: ty, side: tside }
  const path = linePath(line, source, target, way ? (JSON.parse(way) as Point[]) : undefined)
  const color = selected ? 'var(--edge-selected)' : lineOf(line.tone ?? 'neutral')
  const zIndex = lineLayer(line.z ?? 0)
  const pick = (e: React.MouseEvent) => {
    e.stopPropagation()
    const { selection, select } = useDrawing.getState()
    if (!(e.shiftKey || e.metaKey || e.ctrlKey)) {
      useGraphStore.getState().select([])
      select([line.id])
      return
    }
    select(selected ? selection.filter((id) => id !== line.id) : [...selection, line.id])
  }
  const type = () => useDrawing.getState().setEditing(line.id)
  return (
    <>
      <svg
        className="pointer-events-none absolute top-0 left-0 size-px overflow-visible"
        style={{ zIndex, opacity: diff === 'removed' ? 0.4 : undefined }}
        data-testid="drawing-line"
        data-diff={diff}
        data-id={line.id}
        data-selected={selected || undefined}
      >
        {editable && (
          <path
            d={path.d}
            fill="none"
            stroke="transparent"
            strokeWidth={16}
            style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
            className="nopan nodrag nokey"
            onClick={pick}
            onDoubleClick={type}
          />
        )}
        {diff && (
          <path
            d={path.d}
            fill="none"
            stroke={`var(--diff-${diff})`}
            strokeWidth={8}
            strokeOpacity={0.25}
            strokeLinecap="round"
          />
        )}
        <path
          d={path.d}
          fill="none"
          stroke={color}
          strokeWidth={selected ? 2 : 1.5}
          strokeDasharray={dashOf(line.line ?? 'solid')}
          strokeLinecap="round"
        />
        {line.endArrow && <Arrow at={target} angle={path.endAngle} color={color} />}
        {line.startArrow && <Arrow at={source} angle={path.startAngle} color={color} />}
      </svg>
      {(line.label || editing) && (
        <div
          className="nopan nodrag nokey bg-surface absolute top-0 left-0 max-w-60 rounded-sm px-1.5 py-0.5 text-xs"
          style={{
            transform: `translate(-50%, -50%) translate(${path.label.x}px, ${path.label.y}px)`,
            zIndex,
            pointerEvents: editable ? 'all' : 'none',
          }}
          onClick={pick}
          onDoubleClick={type}
        >
          {editing ? (
            <DrawingText
              value={line.label ?? ''}
              max={MAX_LABEL}
              label="Line label"
              className="w-40 text-center"
              onDone={(label) => {
                useDrawing.getState().setEditing(null)
                if (label === null) return
                useDrawing
                  .getState()
                  .edit((d) => updateConnectors(d, new Set([line.id]), (c) => ({ ...c, label })))
              }}
            />
          ) : (
            <span className="text-ink break-words whitespace-pre-wrap">{line.label}</span>
          )}
        </div>
      )}
    </>
  )
})

const Arrow = ({ at, angle, color }: { at: Point; angle: number; color: string }) => (
  <path
    d="M 0 0 L -10 -4.5 L -10 4.5 Z"
    transform={`translate(${at.x} ${at.y}) rotate(${angle})`}
    fill={color}
  />
)

type Change = (at: Point, end: ConnectorEnd) => DrawingConnector

/** The ends (drag onto a thing, or into the open), the bends, and where a new bend can start. */
function Handles({
  line,
  laid,
  onMove,
  onDone,
  onCancel,
}: {
  line: DrawingConnector
  laid: Laid
  onMove: (change: Change, e: React.PointerEvent) => void
  onDone: () => void
  onCancel: () => void
}) {
  const { source, target, way } = laid
  const bends = line.waypoints ?? []
  const middle = linePath(line, source, target, way).label
  const whole = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) })
  // The bend being pulled out: it exists in the line from the first move on.
  const [pulled, setPulled] = useState<{ index: number; before: Point[] } | null>(null)
  const dot = (
    key: string,
    p: Point,
    label: string,
    change: Change,
    kind: 'end' | 'bend' | 'new',
    more: Partial<React.ComponentProps<'button'>> = {},
  ) => (
    <button
      key={key}
      type="button"
      tabIndex={-1}
      aria-label={label}
      data-export="off"
      style={{
        transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)`,
        zIndex: 90_001,
        pointerEvents: 'all',
      }}
      className={
        'nopan nodrag nokey absolute top-0 left-0 cursor-move touch-none rounded-full border border-(--edge-selected) ' +
        (kind === 'end'
          ? 'bg-surface size-3'
          : kind === 'bend'
            ? 'size-2.5 bg-(--edge-selected)'
            : 'bg-surface size-2 opacity-70')
      }
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        more.onPointerDown?.(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onMove(change, e)
      }}
      onPointerUp={() => {
        setPulled(null)
        onDone()
      }}
      onPointerCancel={() => {
        setPulled(null)
        onCancel()
      }}
      onDoubleClick={more.onDoubleClick}
    />
  )
  const other = (end: ConnectorEnd, fixed: ConnectorEnd): ConnectorEnd => {
    const id = end.item ?? end.component
    // Both ends on one thing would draw nothing useful: leave this one free.
    return id && id === (fixed.item ?? fixed.component) ? { x: end.x, y: end.y } : end
  }
  // While a bend is pulled out its handle must stay mounted under the pointer.
  const starts = pulled
    ? newBends({ waypoints: pulled.before }, source, target, middle)
    : newBends(line, source, target, middle)
  const kept = pulled ? pulled.before : bends
  return (
    <>
      {kept.length < MAX_WAYPOINTS &&
        starts.map((p, index) =>
          dot(
            `new-${index}`,
            pulled?.index === index ? (bends[index] ?? p) : p,
            'Add a bend',
            (at) => ({ ...line, waypoints: kept.toSpliced(index, 0, whole(at)) }),
            'new',
            {
              onPointerDown: () => setPulled({ index, before: bends }),
              // It sits in the middle of the line, where a double-click asks for the label.
              onDoubleClick: () => useDrawing.getState().setEditing(line.id),
            },
          ),
        )}
      {!pulled &&
        bends.map((p, index) =>
          dot(
            `bend-${index}`,
            p,
            'Move the bend (double-click removes it)',
            (at) => ({ ...line, waypoints: bends.with(index, whole(at)) }),
            'bend',
            {
              onDoubleClick: () =>
                useDrawing.getState().edit((d) =>
                  updateConnectors(d, new Set([line.id]), (c) => ({
                    ...c,
                    waypoints: bends.toSpliced(index, 1),
                  })),
                ),
            },
          ),
        )}
      {dot(
        'source',
        source,
        'Move the start of the line',
        (_, end) => ({ ...line, source: other(end, line.target) }),
        'end',
      )}
      {dot(
        'target',
        target,
        'Move the end of the line',
        (_, end) => ({ ...line, target: other(end, line.source) }),
        'end',
      )}
    </>
  )
}

function GuideLines({ guides }: { guides: Guides }) {
  const reach = 20_000
  const line = 'pointer-events-none absolute top-0 left-0 bg-(--edge-selected)'
  return (
    <>
      {guides.x !== null && (
        <div
          className={line}
          style={{
            width: 1,
            height: 2 * reach,
            transform: `translate(${guides.x}px, ${-reach}px)`,
            zIndex: 90_000,
          }}
        />
      )}
      {guides.y !== null && (
        <div
          className={line}
          style={{
            height: 1,
            width: 2 * reach,
            transform: `translate(${-reach}px, ${guides.y}px)`,
            zIndex: 90_000,
          }}
        />
      )}
    </>
  )
}

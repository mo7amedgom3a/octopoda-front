/** Making drawn lines, and telling which could be a connection. */
import { add, type ConnectorEnd, type DrawingConnector, isDrawing, newId } from './document'
import { useDrawing } from './store'

type Point = { x: number; y: number }

/** Blue, so it doesn't pass for a connection of the architecture (those are grey). */
export const newLine = (source: ConnectorEnd, target: ConnectorEnd): DrawingConnector => ({
  id: newId(),
  source,
  target,
  routing: 'elbow',
  endArrow: true,
  tone: 'blue',
})

/** Add a line to the open page and select it. */
export function addLine(line: DrawingConnector) {
  const store = useDrawing.getState()
  if (!store.edit((d) => add(d, { items: [], connectors: [line] }))) return false
  store.setTool('select')
  store.select([line.id])
  return true
}

/** A line between two components can become a real connection. */
export const joinsComponents = (line: DrawingConnector) =>
  line.source.component && line.target.component && line.source.component !== line.target.component
    ? { from: line.source.component, to: line.target.component }
    : null

/** An end on a canvas node, on the side the person took hold of. */
export const endOn = (id: string, side: string | null | undefined, at: Point): ConnectorEnd => ({
  x: Math.round(at.x),
  y: Math.round(at.y),
  ...(isDrawing(id) ? { item: id } : { component: id }),
  ...(side ? { side: side as ConnectorEnd['side'] } : {}),
})

/**
 * Commands for the canvas from outside it (the ⌘K palette). A command sent while the canvas is
 * not mounted (the palette navigates there first) waits until the canvas takes it.
 */
export type CanvasCommand =
  | { type: 'tidy' }
  | { type: 'focus'; componentId: string }
  /** Show a layout draft (from the diagram agent) on the canvas, to apply or discard. */
  | { type: 'preview-layout'; draftId: string }
  /** Show drawings and looks the agent prepared, to apply or discard. */
  | { type: 'preview-canvas'; draftId: string }
  /** Open a page and, when given, select something drawn on it. */
  | { type: 'open-page'; page: string; itemId?: string }

type Listener = (command: CanvasCommand) => void

let pending: CanvasCommand | null = null
const listeners = new Set<Listener>()

export function sendCanvasCommand(command: CanvasCommand) {
  if (listeners.size === 0) {
    pending = command
    return
  }
  for (const listener of listeners) listener(command)
}

/** Leave a command for the canvas that mounts next (the page is about to change). */
export function queueCanvasCommand(command: CanvasCommand) {
  pending = command
}

/** Subscribe the mounted canvas; a command that arrived before it mounted is delivered first. */
export function listenCanvasCommands(listener: Listener): () => void {
  listeners.add(listener)
  if (pending) {
    const command = pending
    pending = null
    listener(command)
  }
  return () => {
    listeners.delete(listener)
  }
}

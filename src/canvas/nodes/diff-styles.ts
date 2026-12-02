import type { CanvasNodeData } from '../model'

export type Diff = NonNullable<CanvasNodeData['diff']>

/** Border + tint per diff kind. Added nodes are ghosts: dashed, until accepted. */
export const DIFF_FRAME: Record<Diff, string> = {
  added: 'border-dashed border-diff-added! ring-2 ring-diff-added/25',
  changed: 'border-diff-changed! ring-2 ring-diff-changed/25',
  removed: 'border-diff-removed! opacity-(--diff-ghost-opacity)',
}

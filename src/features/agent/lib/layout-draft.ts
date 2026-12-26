export interface Metrics {
  width?: number
  height?: number
  crossings?: number
  readableZoom?: number | null
}

/** One arrangement of the page, saved as a draft of its own. */
export interface LayoutOption {
  draftId: string
  title: string
  reason: string
  recommended?: boolean
}

/** The diagram designer's report: a layout draft to preview on the canvas (nothing moved yet). */
export interface LayoutDraftReport {
  /** The arrangements it compared, best first; `draftId` is the recommended one. */
  options?: LayoutOption[]
  draftId?: string
  after?: Metrics | null
  before?: Metrics | null
  board?: { frame?: string | null } | null
  changes?: { moved?: number; hiddenAdded?: number } | null
}

export function layoutDraftOf(report: Record<string, unknown> | null | undefined) {
  const diagram = report?.diagram as LayoutDraftReport | undefined
  return diagram && typeof diagram.draftId === 'string' ? diagram : null
}

/** The canvas designer's report: drawings and looks to preview on the canvas (nothing saved yet). */
export interface CanvasDraftReport {
  draftId: string
  viewId?: string
  counts?: { added?: number; changed?: number; removed?: number; components?: number } | null
  summary?: string
}

export function canvasDraftOf(report: Record<string, unknown> | null | undefined) {
  const canvas = report?.canvas as CanvasDraftReport | undefined
  return canvas && typeof canvas.draftId === 'string' ? canvas : null
}

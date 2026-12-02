import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react'

/** PNG of the whole diagram (not just what's on screen), on the canvas background. */
export async function exportCanvasPng(nodes: Node[], fileName: string) {
  const { toPng } = await import('html-to-image')
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport')
  if (!viewport || nodes.length === 0) return
  const bounds = getNodesBounds(nodes)
  const width = Math.min(4096, Math.max(800, bounds.width + 160))
  const height = Math.min(4096, Math.max(600, bounds.height + 160))
  const t = getViewportForBounds(bounds, width, height, 0.2, 2, 0.08)
  const background = getComputedStyle(document.body).backgroundColor
  const url = await toPng(viewport, {
    backgroundColor: background,
    width,
    height,
    pixelRatio: 2,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${t.x}px, ${t.y}px) scale(${t.zoom})`,
    },
  })
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
}

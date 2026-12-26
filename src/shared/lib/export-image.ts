import { getViewportForBounds, type Rect } from '@xyflow/react'

/**
 * The whole diagram as an image (not just what's on screen), on the canvas background. `boxes`:
 * everything drawn, in canvas coordinates. Handles and selection marks stay out.
 */
export async function exportCanvasImage(
  boxes: Rect[],
  fileName: string,
  format: 'png' | 'svg' = 'png',
) {
  const { toPng, toSvg } = await import('html-to-image')
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport')
  if (!viewport || boxes.length === 0) return
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const bounds = {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  }
  const width = Math.min(4096, Math.max(800, bounds.width + 160))
  const height = Math.min(4096, Math.max(600, bounds.height + 160))
  const t = getViewportForBounds(bounds, width, height, 0.2, 2, 48)
  const background = getComputedStyle(document.body).backgroundColor
  const url = await (format === 'svg' ? toSvg : toPng)(viewport, {
    backgroundColor: background,
    width,
    height,
    pixelRatio: 2,
    filter: (el) =>
      !(el instanceof HTMLElement) ||
      !(
        el.dataset.export === 'off' ||
        el.classList.contains('react-flow__handle') ||
        el.classList.contains('react-flow__resize-control')
      ),
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${t.x}px, ${t.y}px) scale(${t.zoom})`,
    },
  })
  const a = document.createElement('a')
  a.href = url
  a.download = `${fileName}.${format}`
  a.click()
}

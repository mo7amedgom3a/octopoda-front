/** The frames an organized layout can be sized for (the diagram engine's `FRAMES`). */
export const FRAMES = [
  { id: 'none', label: 'Fit to content' },
  { id: 'slide-16x9', label: 'Slide 16:9' },
  { id: 'a4-landscape', label: 'A4 landscape' },
  { id: 'a3-landscape', label: 'A3 landscape' },
] as const

export type FrameId = (typeof FRAMES)[number]['id']

export function frameLabel(frame: string | null | undefined): string {
  if (!frame || frame === 'none') return 'Fit to content'
  if (frame === 'custom') return 'Custom frame'
  return FRAMES.find((item) => item.id === frame)?.label ?? frame
}

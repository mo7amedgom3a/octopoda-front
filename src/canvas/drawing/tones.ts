import type { LineStyle, Tone } from './document'

export const TONES: readonly Tone[] = ['none', 'neutral', 'blue', 'green', 'amber', 'red', 'purple']

const SOLID: Record<Exclude<Tone, 'none'>, string> = {
  neutral: 'var(--ink-3)',
  blue: 'var(--blue-solid)',
  green: 'var(--green-solid)',
  amber: 'var(--amber-solid)',
  red: 'var(--red-solid)',
  purple: 'var(--violet-solid)',
}

export const strokeOf = (tone: Tone) => (tone === 'none' ? 'transparent' : SOLID[tone])
export const fillOf = (tone: Tone) =>
  tone === 'none'
    ? 'transparent'
    : tone === 'neutral'
      ? 'var(--surface)'
      : `color-mix(in oklab, ${SOLID[tone]} 14%, var(--surface))`
export const textOf = (tone: Tone) =>
  tone === 'none' || tone === 'neutral' ? 'var(--ink)' : SOLID[tone]
/** Lines and icons are always visible: `none` is the neutral colour. */
export const lineOf = (tone: Tone) => strokeOf(tone === 'none' ? 'neutral' : tone)

export const dashOf = (line: LineStyle) =>
  line === 'dashed' ? '7 5' : line === 'dotted' ? '1.5 4' : undefined

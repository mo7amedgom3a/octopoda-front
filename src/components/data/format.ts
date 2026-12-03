const fmt = (currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2 })

export function formatCents(cents: number, currency = 'USD') {
  return fmt(currency).format(cents / 100)
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
export const abs = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.35],
  ['month', 12],
  ['year', Infinity],
]

export function formatRelative(date: Date, now = Date.now()) {
  let value = (date.getTime() - now) / 1000
  for (const [unit, size] of STEPS) {
    if (Math.abs(value) < size) {
      return unit === 'second' && Math.abs(value) < 30
        ? 'just now'
        : rtf.format(Math.round(value), unit)
    }
    value /= size
  }
  return abs.format(date)
}

/** Headline money: `$184.20` below $10k, `$18.4K` above (stat tiles, chart centers). */
export function formatCentsShort(cents: number, currency = 'USD') {
  if (Math.abs(cents) < 1_000_000) return formatCents(cents, currency)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(cents / 100)
}

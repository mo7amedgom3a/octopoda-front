import { useEffect, useState } from 'react'

import { abs, formatRelative } from './format'

/** "3 min ago", with the exact time on hover. Re-renders every 30s. */
export function RelativeTime({ value, className }: { value: string | Date; className?: string }) {
  const date = typeof value === 'string' ? new Date(value) : value
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])
  return (
    <time dateTime={date.toISOString()} title={abs.format(date)} className={className}>
      {formatRelative(date)}
    </time>
  )
}

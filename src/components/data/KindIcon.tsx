import { Box } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/shared/lib/utils'

import { categoryBarClass } from './categories'

/** Catalog icon with a thin category bar on its left. Falls back to a neutral box. */
export function KindIcon({
  src,
  category,
  label,
  size = 20,
  bar = true,
  className,
}: {
  src?: string | null
  category?: string | null
  label?: string
  size?: number
  bar?: boolean
  className?: string
}) {
  const [broken, setBroken] = useState(false)
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5', className)}>
      {bar && (
        <span
          className={cn('w-[3px] self-stretch rounded-full', categoryBarClass(category))}
          aria-hidden
        />
      )}
      {src && !broken ? (
        <img
          src={src}
          alt={label ?? ''}
          width={size}
          height={size}
          className="shrink-0 rounded-[3px]"
          onError={() => setBroken(true)}
          draggable={false}
        />
      ) : (
        <Box style={{ width: size, height: size }} className="text-ink-3" aria-label={label} />
      )}
    </span>
  )
}

import { useRef, useState } from 'react'

import { cn } from '@/shared/lib/utils'

/** Types a text in place. Enter keeps it, Shift+Enter starts a new line, Escape drops it. */
export function DrawingText({
  value,
  max,
  label,
  className,
  style,
  onDone,
}: {
  value: string
  max: number
  label: string
  className?: string
  style?: React.CSSProperties
  /** `null`: nothing changed. */
  onDone: (text: string | null) => void
}) {
  const [text, setText] = useState(value)
  // Removing the field blurs it: only the first answer counts.
  const done = useRef(false)
  const answer = (result: string | null) => {
    if (done.current) return
    done.current = true
    onDone(result)
  }
  const finish = () => answer(text.trim() === value ? null : text.trim())
  return (
    <textarea
      autoFocus
      aria-label={label}
      value={text}
      maxLength={max}
      rows={Math.max(1, text.split('\n').length)}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={finish}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') answer(null)
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault()
          finish()
        }
      }}
      style={style}
      className={cn(
        'nodrag nopan nowheel nokey pointer-events-auto resize-none bg-transparent outline-none',
        className,
      )}
    />
  )
}

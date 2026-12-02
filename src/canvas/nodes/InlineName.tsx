import { useState } from 'react'

import { cn } from '@/shared/lib/utils'
import { submitUiActions } from '@/services/changeset.service'

/** Node title; double-click to rename (one `update` action). */
export function InlineName({
  id,
  name,
  editable,
  className,
}: {
  id: string
  name: string
  editable: boolean
  className?: string
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  if (editing) {
    const commit = () => {
      setEditing(false)
      const next = value.trim()
      if (next && next !== name)
        void submitUiActions([{ type: 'update', componentId: id, name: next }], { label: 'Rename' })
    }
    return (
      <input
        autoFocus
        aria-label="Name"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setEditing(false)
        }}
        className="nodrag bg-sunken ring-ring w-full min-w-0 rounded-[4px] px-1 text-sm font-medium ring-1 outline-none"
      />
    )
  }
  return (
    <span
      className={cn('truncate', className)}
      title={name}
      onDoubleClick={(e) => {
        if (!editable) return
        e.stopPropagation()
        setValue(name)
        setEditing(true)
      }}
    >
      {name}
    </span>
  )
}

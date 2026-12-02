import { useEffect, useRef } from 'react'

import { intentLabel } from '@/canvas/rules'

export interface IntentRequest {
  x: number
  y: number
  fromName: string
  toName: string
  choices: string[]
  onPick: (intent: string) => void
}

/** "How does A connect to B?": only the intents the catalog allows. Esc or click outside cancels. */
export function IntentPicker({
  request,
  onClose,
}: {
  request: IntentRequest
  onClose: () => void
}) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus(), [])
  return (
    <div
      className="fixed inset-0 z-50"
      onPointerDown={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div
        role="dialog"
        aria-label="Choose how they connect"
        onPointerDown={(e) => e.stopPropagation()}
        style={{ left: request.x, top: request.y }}
        className="bg-popover shadow-2 absolute w-60 rounded-md border p-1"
      >
        <p className="text-ink-3 px-2 pt-1.5 pb-1 text-xs">
          How does <span className="text-ink font-medium">{request.fromName}</span> connect to{' '}
          <span className="text-ink font-medium">{request.toName}</span>?
        </p>
        {request.choices.map((choice, i) => (
          <button
            key={choice}
            ref={i === 0 ? first : undefined}
            type="button"
            onClick={() => {
              request.onPick(choice)
              onClose()
            }}
            className="hover:bg-muted focus-visible:bg-muted flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm focus-visible:outline-none"
          >
            {intentLabel(choice)}
          </button>
        ))}
      </div>
    </div>
  )
}

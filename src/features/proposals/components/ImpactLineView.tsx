import type { ReactNode } from 'react'

/** The impact line's layout, with no data fetching: `diff · cost · findings`. */
export function ImpactLineView({
  diff,
  cost,
  findings,
}: {
  diff: ReactNode
  cost?: ReactNode
  findings?: ReactNode
}) {
  return (
    <div className="text-2xs flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="impact-line">
      {diff}
      {cost && (
        <>
          <span className="text-ink-4" aria-hidden>
            ·
          </span>
          {cost}
        </>
      )}
      {findings && (
        <>
          <span className="text-ink-4" aria-hidden>
            ·
          </span>
          <span className="text-ink-3">{findings}</span>
        </>
      )}
    </div>
  )
}

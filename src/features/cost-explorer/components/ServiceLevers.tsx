import { formatCents } from '@/components/data'
import type { LeverOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'

import { useScenarioStore, type LeverRef, type LeverValue, type Scenario } from '../store'
import { LeverControl } from './LeverControl'

/** Delta text in ink colors with a sign; never color alone. */
export function DeltaText({ cents, currency = 'USD' }: { cents: number; currency?: string }) {
  if (!cents) return <span className="text-ink-3 tabular text-xs">no change</span>
  return (
    <span className={cn('tabular text-xs font-medium', cents > 0 ? 'text-ink' : 'text-ink-2')}>
      {cents > 0 ? '+' : '−'}
      {formatCents(Math.abs(cents), currency)}/mo
    </span>
  )
}

/**
 * The levers of one service (or the workload levers when `serviceId` is null), bound to the
 * architecture's scenario store.
 */
export function LeverList({
  arcId,
  serviceId,
  levers,
  scenario,
  disabled,
}: {
  arcId: string
  serviceId: string | null
  levers: LeverOut[]
  scenario: Scenario
  disabled?: boolean
}) {
  const setLever = useScenarioStore((s) => s.setLever)
  const setFocus = useScenarioStore((s) => s.setFocus)
  const values = serviceId === null ? scenario.global : (scenario.services[serviceId] ?? {})
  return (
    <div className="flex flex-col gap-0.5">
      {levers.map((lever) => {
        const ref: LeverRef = { serviceId, lever: lever.key }
        const focused =
          scenario.focus?.serviceId === serviceId && scenario.focus.lever === lever.key
        return (
          <LeverControl
            key={lever.key}
            // The scenario's own value wins: the priced response lags the debounce.
            lever={lever.key in values ? { ...lever, current: values[lever.key] } : lever}
            anchor={lever.current as LeverValue | null}
            changed={lever.key in values}
            focused={focused}
            disabled={disabled}
            onChange={(value) => {
              setLever(arcId, ref, value)
              if (!scenario.focus) setFocus(arcId, ref)
            }}
            onReset={() => setLever(arcId, ref, undefined)}
            onFocus={() => setFocus(arcId, focused ? null : ref)}
          />
        )
      })}
    </div>
  )
}

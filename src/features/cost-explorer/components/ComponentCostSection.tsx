import { formatCents } from '@/components/data'

import { useCostScenario } from '../api/scenario'
import { useScenario, useScenarioStore, type LeverRef } from '../store'
import { SensitivityChart } from './charts'
import { DeltaText, LeverList } from './ServiceLevers'

/**
 * One service's cost levers in the inspector, with a small curve for the focused (or first) lever.
 * It shares the architecture's scenario with the cost page, so a change here shows up there.
 * Renders nothing for free or unpriced components.
 */
export function ComponentCostSection({
  arcId,
  componentId,
  readOnly,
  wrap,
}: {
  arcId: string
  componentId: string
  readOnly?: boolean
  /** The host's section chrome (title, separators). */
  wrap: (content: React.ReactNode, actions: React.ReactNode) => React.ReactNode
}) {
  const scenario = useScenario(arcId)
  const setLever = useScenarioStore((s) => s.setLever)
  const own = scenario.focus?.serviceId === componentId ? scenario.focus : null
  // Ask once without a curve to learn the levers, then curve the focused or first one.
  const probe = useCostScenario(arcId, scenario, {})
  const service = probe.data?.services.find((s) => s.serviceId === componentId)
  const focus: LeverRef | null =
    own ?? (service?.levers[0] ? { serviceId: componentId, lever: service.levers[0].key } : null)
  const curved = useCostScenario(arcId, scenario, {
    sensitivity: focus ? [focus] : [],
    enabled: Boolean(focus),
  })

  if (!service || !service.levers.length) return null
  const currency = probe.data?.scenario.currency ?? 'USD'
  const lever = service.levers.find((l) => l.key === focus?.lever)
  const curve = curved.data?.sensitivity[0]
  const delta = service.scenarioCents - service.baselineCents

  return wrap(
    <div className="flex flex-col gap-2" data-testid="component-cost">
      <LeverList
        arcId={arcId}
        serviceId={componentId}
        levers={service.levers}
        scenario={scenario}
        disabled={Boolean(readOnly)}
      />
      {curve && lever && (
        <div className="px-2">
          <p className="text-ink-3 text-2xs mb-1">Monthly total by {lever.label.toLowerCase()}</p>
          <SensitivityChart
            curve={curve}
            lever={lever}
            currency={currency}
            height={140}
            onPick={readOnly || !focus ? undefined : (value) => setLever(arcId, focus, value)}
          />
        </div>
      )}
    </div>,
    <span className="flex items-baseline gap-2">
      <span className="tabular text-xs font-medium">
        {formatCents(service.scenarioCents, currency)}/mo
      </span>
      {delta !== 0 && <DeltaText cents={delta} currency={currency} />}
    </span>,
  )
}

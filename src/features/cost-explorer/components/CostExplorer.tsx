import { useNavigate } from '@tanstack/react-router'
import { ChevronRight, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { ChartFrame, StatRow, StatTile } from '@/components/charts'
import { CostValue, formatCents } from '@/components/data'
import { EmptyState, ErrorState, ListSkeleton, errorMessage } from '@/components/feedback'
import type { CostScenarioOut, LeverOut, UsageProfileName } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import { useApplyScenario, useCostScenario } from '../api/scenario'
import { changeCount, useScenario, useScenarioStore, type LeverRef } from '../store'
import { CostRangeBand, ScenarioBreakdown, SensitivityChart, TornadoChart } from './charts'
import { DeltaText, LeverList } from './ServiceLevers'

const SAVED = '__saved'
const PROFILES: { value: UsageProfileName; label: string }[] = [
  { value: 'sandbox', label: 'Sandbox / MVP' },
  { value: 'growth', label: 'Production growth' },
  { value: 'scale', label: 'High-scale enterprise' },
]

/** The lever a ref points at in a scenario response (workload levers have no service). */
function findLever(data: CostScenarioOut, ref: LeverRef | null): LeverOut | undefined {
  if (!ref) return undefined
  const pool =
    ref.serviceId === null
      ? data.globalLevers
      : data.services.find((s) => s.serviceId === ref.serviceId)?.levers
  return pool?.find((lever) => lever.key === ref.lever)
}

/**
 * What-if cost: every service's levers on the left; on the right how the total responds to the
 * focused lever, where the money goes against the saved architecture, which levers swing it most,
 * and how much it depends on traffic. Nothing changes until "Apply": workload levers are saved as
 * the architecture's assumptions, configuration levers become a proposal to review.
 */
export function CostExplorer({ architectureId }: { architectureId: string }) {
  const scenario = useScenario(architectureId)
  const setFocus = useScenarioStore((s) => s.setFocus)
  const setLever = useScenarioStore((s) => s.setLever)
  const reset = useScenarioStore((s) => s.reset)
  const canEdit = usePermission('edit')
  const navigate = useNavigate()
  const [profile, setProfile] = useState<UsageProfileName | undefined>()
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const query = useCostScenario(architectureId, scenario, {
    profile,
    sensitivity: scenario.focus ? [scenario.focus] : [],
    tornado: true,
    range: true,
  })
  const apply = useApplyScenario(architectureId)
  const data = query.data

  // Focus the costliest service's first lever so the curve has something to show on arrival.
  const first = data?.services[0]
  useEffect(() => {
    if (!scenario.focus && first?.levers[0]) {
      setFocus(architectureId, { serviceId: first.serviceId, lever: first.levers[0].key })
    }
  }, [architectureId, first, scenario.focus, setFocus])

  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <ListSkeleton rows={6} />
  if (data === null || data === undefined) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title="No prices for this region"
        description="Cost levers need list prices for the architecture's region."
        className="rounded-lg border border-dashed py-12"
      />
    )
  }

  const currency = data.scenario.currency
  const names = Object.fromEntries(data.services.map((s) => [s.serviceId, s.handle]))
  const changes = changeCount(scenario)
  const focusLever = findLever(data, scenario.focus)
  const curve = data.sensitivity[0]
  const focusName = scenario.focus?.serviceId ? names[scenario.focus.serviceId] : 'Workload'
  const stale = query.isFetching

  function runApply() {
    apply.mutate(
      { scenario, profile },
      {
        onSuccess: (applied) => {
          const saved = applied.assumptionsSaved ? 'Workload assumptions saved' : null
          if (applied.proposalId) {
            toast.success(saved ? `${saved}; proposal ready to review` : 'Proposal ready to review')
            void navigate({
              to: '/architectures/$architectureId',
              params: { architectureId },
              search: { proposal: applied.proposalId },
            })
          } else {
            toast.success(saved ?? 'Nothing to apply')
          }
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  return (
    <div className="flex flex-col gap-4" data-testid="cost-explorer">
      {/* One filter row scopes every chart below it. */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={profile ?? SAVED}
          onValueChange={(v) => setProfile(v === SAVED ? undefined : (v as UsageProfileName))}
        >
          <SelectTrigger size="sm" aria-label="Workload profile" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SAVED}>Saved workload ({data.baseline.profile})</SelectItem>
            {PROFILES.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-ink-3 text-xs">
          {changes ? `${changes} change${changes === 1 ? '' : 's'}` : 'Turn a lever to compare'}
        </span>
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          disabled={!changes && !profile}
          onClick={() => {
            reset(architectureId)
            setProfile(undefined)
          }}
        >
          <RotateCcw /> Reset
        </Button>
        <Button
          size="sm"
          disabled={!canEdit || (!changes && !profile) || apply.isPending}
          title={canEdit ? undefined : 'Needs the engineer role'}
          onClick={runApply}
        >
          {apply.isPending ? 'Applying…' : 'Apply'}
        </Button>
      </div>

      <StatRow>
        <StatTile
          label="Scenario"
          value={<CostValue cents={data.scenario.totalMonthlyCents} currency={currency} short />}
          hint={`${data.scenario.region} · ${data.scenario.profile}`}
        />
        <StatTile
          label="Against saved"
          value={<DeltaText cents={data.deltaCents} currency={currency} />}
          hint={`Saved ${formatCents(data.baseline.totalMonthlyCents, currency)}/mo`}
        />
        {data.range && (
          <StatTile
            label="Traffic range"
            value={
              <span className="text-base">
                {formatCents(data.range.lowCents, currency)} –{' '}
                {formatCents(data.range.highCents, currency)}
              </span>
            }
            hint={`workload ×${data.range.lowFactor} to ×${data.range.highFactor}`}
          />
        )}
      </StatRow>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(300px,380px)_1fr]">
        <section aria-label="Cost levers" className="bg-surface flex flex-col rounded-lg border">
          <LeverGroup
            title="Workload"
            subtitle="Applies to every service"
            open={open.__global ?? false}
            onToggle={() => setOpen((o) => ({ ...o, __global: !o.__global }))}
          >
            <LeverList
              arcId={architectureId}
              serviceId={null}
              levers={data.globalLevers}
              scenario={scenario}
            />
          </LeverGroup>
          {data.services.map((service) => (
            <LeverGroup
              key={service.serviceId}
              title={service.handle}
              subtitle={service.type.replace(/^aws_/, '')}
              trailing={
                <span className="flex flex-col items-end">
                  <span className="tabular text-xs font-medium">
                    {formatCents(service.scenarioCents, currency)}
                  </span>
                  {service.scenarioCents !== service.baselineCents && (
                    <DeltaText
                      cents={service.scenarioCents - service.baselineCents}
                      currency={currency}
                    />
                  )}
                </span>
              }
              // The focused service starts open; after that the reader's toggle wins.
              open={open[service.serviceId] ?? service.serviceId === scenario.focus?.serviceId}
              onToggle={() =>
                setOpen((o) => ({
                  ...o,
                  [service.serviceId]: !(
                    o[service.serviceId] ?? service.serviceId === scenario.focus?.serviceId
                  ),
                }))
              }
            >
              <LeverList
                arcId={architectureId}
                serviceId={service.serviceId}
                levers={service.levers}
                scenario={scenario}
              />
            </LeverGroup>
          ))}
        </section>

        <div className={cn('grid gap-3 transition-opacity xl:grid-cols-2', stale && 'opacity-70')}>
          <ChartFrame
            className="xl:col-span-2"
            title={focusLever ? `${focusName} · ${focusLever.label}` : 'Sensitivity'}
            caption="Monthly total at each value, everything else held. Click a point to use it."
          >
            {curve && focusLever ? (
              <SensitivityChart
                curve={curve}
                lever={focusLever}
                currency={currency}
                onPick={(value) =>
                  scenario.focus && setLever(architectureId, scenario.focus, value)
                }
              />
            ) : (
              <p className="text-ink-3 text-xs">Pick a lever (the curve icon) to see its curve.</p>
            )}
          </ChartFrame>
          <ChartFrame
            title="Where the money goes"
            caption="Saved architecture against the scenario"
          >
            <ScenarioBreakdown
              currency={currency}
              rows={data.services.map((s) => ({
                key: s.serviceId,
                label: s.handle,
                baseline: s.baselineCents,
                scenario: s.scenarioCents,
                onSelect: () => setOpen((o) => ({ ...o, [s.serviceId]: true })),
              }))}
            />
          </ChartFrame>
          <ChartFrame title="What moves the total" caption="Each lever alone, one step down and up">
            <TornadoChart
              bars={data.tornado}
              names={names}
              baseCents={data.scenario.totalMonthlyCents}
              currency={currency}
              onSelect={(bar) => {
                setFocus(architectureId, { serviceId: bar.serviceId ?? null, lever: bar.lever })
                if (bar.serviceId) setOpen((o) => ({ ...o, [bar.serviceId as string]: true }))
              }}
            />
          </ChartFrame>
          {data.range && (
            <ChartFrame
              className="xl:col-span-2"
              title="Range"
              caption="Low, expected and high workload"
            >
              <CostRangeBand range={data.range} currency={currency} />
            </ChartFrame>
          )}
        </div>
      </div>
      {data.scenario.unpriced.length > 0 && (
        <p className="text-ink-3 text-xs">
          Not priced: {data.scenario.unpriced.map((u) => names[u.serviceId] ?? u.type).join(', ')}.
        </p>
      )}
    </div>
  )
}

function LeverGroup({
  title,
  subtitle,
  trailing,
  open,
  onToggle,
  children,
}: {
  title: string
  subtitle: string
  trailing?: React.ReactNode
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="border-t first:border-t-0">
      <button
        type="button"
        className="hover:bg-sunken flex w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
        onClick={onToggle}
      >
        <ChevronRight
          className={cn('text-ink-3 size-4 transition-transform', open && 'rotate-90')}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm">{title}</span>
          <span className="text-ink-3 text-2xs truncate">{subtitle}</span>
        </span>
        {trailing}
      </button>
      {open && <div className="px-1 pb-2">{children}</div>}
    </div>
  )
}

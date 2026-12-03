import { Coins } from 'lucide-react'
import { useState } from 'react'

import { CostDelta, CostValue } from '@/components/data'
import { EmptyState, ErrorState, errorMessage } from '@/components/feedback'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'
import type {
  AppModulesCostApiSchemasEstimateOut,
  AppModulesEvidenceApiSchemasEstimateOut,
  UsageProfileName,
} from '@/shared/api/sdk'

import { useModels, useProfiles } from '../api/hooks'
import { useWhatIfEstimate } from '../api/mutations'
import { isUnpricedRegion, money } from '../lib/presentation'
import { TargetLink } from './TargetLink'

type Estimate = AppModulesEvidenceApiSchemasEstimateOut

/**
 * The cost half of evidence: the stored estimate that came with the scan, plus an ephemeral what-if
 * computed against the live graph under another workload profile.
 */
export function CostPanel({
  arcId,
  estimate,
  isPending,
  error,
  onRetry,
  scanFailed,
}: {
  arcId: string
  estimate: Estimate | null | undefined
  isPending: boolean
  error: unknown
  onRetry: () => void
  /** The last scan ended without evidence, so "no estimate" has a reason. */
  scanFailed?: boolean
}) {
  if (error) {
    if (isUnpricedRegion(error)) {
      return (
        <EmptyState
          icon={Coins}
          title="No prices for this region"
          description={errorMessage(error)}
          className="rounded-lg border border-dashed py-10"
        />
      )
    }
    return <ErrorState compact error={error} onRetry={onRetry} />
  }
  if (isPending) return <Skeleton className="h-48 w-full rounded-lg" />
  if (!estimate) {
    return (
      <EmptyState
        icon={Coins}
        title="No estimate yet"
        description={
          scanFailed
            ? 'The last scan failed before pricing. Open its steps above.'
            : 'A scan also prices the version with the in-house cost engine.'
        }
        className="rounded-lg border border-dashed py-10"
      />
    )
  }

  const lines = [...estimate.lines].sort((a, b) => b.monthlyCents - a.monthlyCents)
  const unpriced = estimate.assumptions.unpriced ?? []
  const notes = estimate.assumptions.notes ?? []
  const hints = estimate.assumptions.hints ?? []

  return (
    <div className="space-y-4" data-testid="cost-panel">
      {scanFailed && (
        <p className="border-diff-changed/40 bg-diff-changed-bg text-diff-changed-fg rounded-md border px-2.5 py-1.5 text-xs">
          The last scan failed before the scanners reported. This estimate comes from the cost step
          only.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-2xs text-ink-4 tracking-wide uppercase">Estimated monthly</p>
          <p className="text-xl font-semibold tabular-nums">
            <CostValue cents={estimate.totalCents} currency={estimate.currency} />
          </p>
        </div>
        <dl className="text-2xs text-ink-3 flex flex-wrap gap-x-5 gap-y-1">
          <div>
            <dt className="text-ink-4 inline">Hidden </dt>
            <dd className="inline tabular-nums">
              <CostValue cents={estimate.hiddenCents} currency={estimate.currency} />
            </dd>
          </div>
          <div>
            <dt className="text-ink-4 inline">Unallocated </dt>
            <dd className="inline tabular-nums">
              <CostValue cents={estimate.unallocatedCents} currency={estimate.currency} />
            </dd>
          </div>
          <div>
            <dt className="text-ink-4 inline">Prices </dt>
            <dd className="inline">{estimate.priceDate}</dd>
          </div>
          <div>
            <dt className="text-ink-4 inline">Region </dt>
            <dd className="inline">{estimate.assumptions.region}</dd>
          </div>
          {estimate.assumptions.profile && (
            <div>
              <dt className="text-ink-4 inline">Profile </dt>
              <dd className="inline">{estimate.assumptions.profile}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="max-h-[360px] overflow-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-ink-3 sticky top-0 text-left text-xs">
            <tr>
              <th className="px-3 py-2 font-medium">Line</th>
              <th className="px-3 py-2 font-medium">Component</th>
              <th className="px-3 py-2 text-right font-medium">Monthly</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {lines.map((line, index) => (
              <tr key={`${line.label}-${line.componentId ?? 'none'}-${index}`}>
                <td className="px-3 py-1.5">
                  <span className="flex items-center gap-2">
                    {line.label}
                    {line.isHidden && <Badge variant="secondary">Hidden</Badge>}
                  </span>
                  {line.formula && (
                    <span className="text-2xs text-ink-4 block font-mono">{line.formula}</span>
                  )}
                </td>
                <td className="px-3 py-1.5">
                  <TargetLink arcId={arcId} componentId={line.componentId} />
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {money(line.monthlyCents, estimate.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {unpriced.length > 0 && (
        <div className="text-2xs text-ink-3 space-y-1">
          <p className="text-ink-4 font-medium tracking-wide uppercase">Not priced</p>
          <ul className="space-y-0.5">
            {unpriced.map((item) => (
              <li key={`${item.componentId ?? item.typeKey}-${item.reason}`}>
                <span className="font-mono">{item.typeKey}</span> — {item.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(notes.length > 0 || hints.length > 0) && (
        <div className="text-2xs text-ink-3 space-y-1">
          {notes.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {hints.map((hint) => (
            <p key={hint} className="text-ink-4">
              {hint}
            </p>
          ))}
        </div>
      )}

      <WhatIf arcId={arcId} estimate={estimate} />
    </div>
  )
}

/** Ephemeral: `POST …/cost-estimate` prices the live graph, so nothing here is stored. */
function WhatIf({ arcId, estimate }: { arcId: string; estimate: Estimate }) {
  const profiles = useProfiles()
  const models = useModels()
  const [profile, setProfile] = useState<string>(
    estimate.assumptions.profile ?? profiles.data?.[0]?.name ?? 'growth',
  )
  const [includeModel, setIncludeModel] = useState(false)
  const [model, setModel] = useState('claude-3-5-sonnet')
  const [modelCalls, setModelCalls] = useState('100000')
  const whatIf = useWhatIfEstimate(arcId)
  const result = whatIf.data as AppModulesCostApiSchemasEstimateOut | undefined

  function run() {
    whatIf.mutate({
      profile: profile as UsageProfileName,
      usageOverrides: includeModel
        ? {
            include_model_tokens: true,
            model,
            model_calls_per_month: Math.max(0, Number(modelCalls) || 0),
          }
        : {},
    })
  }

  return (
    <div className="bg-sunken rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">What if</p>
          <p className="text-2xs text-ink-3">
            Reprices the current graph under another workload profile. Not stored.
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Select value={profile} onValueChange={setProfile}>
            <SelectTrigger size="sm" aria-label="Workload profile">
              <SelectValue placeholder="Profile" />
            </SelectTrigger>
            <SelectContent>
              {(profiles.data ?? []).map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={run} disabled={whatIf.isPending}>
            {whatIf.isPending ? 'Pricing…' : 'Estimate'}
          </Button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex items-center gap-2 text-xs">
          <Checkbox checked={includeModel} onCheckedChange={(v) => setIncludeModel(v === true)} />
          Include model inference
        </label>
        <Select value={model} onValueChange={setModel} disabled={!includeModel}>
          <SelectTrigger size="sm" aria-label="Bedrock model" className="w-[190px]">
            <SelectValue placeholder="Model" />
          </SelectTrigger>
          <SelectContent>
            {(models.data ?? []).map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.label} · ${item.inputPerMillion}/M in
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          aria-label="Model calls per month"
          className="h-8 w-[135px]"
          type="number"
          min={0}
          step={1000}
          value={modelCalls}
          onChange={(e) => setModelCalls(e.target.value)}
          disabled={!includeModel}
        />
        <span className="text-2xs text-ink-4">
          calls/month · model tokens are excluded by default
        </span>
      </div>

      {whatIf.error && !isUnpricedRegion(whatIf.error) && (
        <p role="alert" className="text-diff-removed-fg mt-2 text-xs">
          {errorMessage(whatIf.error)}
        </p>
      )}
      {whatIf.error && isUnpricedRegion(whatIf.error) && (
        <p className="text-ink-3 mt-2 text-xs">{errorMessage(whatIf.error)}</p>
      )}
      {result && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-medium tabular-nums">
            <CostValue cents={result.totalMonthlyCents} currency={result.currency} />
          </span>
          <CostDelta cents={result.totalMonthlyCents - estimate.totalCents} />
          <span className="text-2xs text-ink-3">
            hidden{' '}
            <span className="tabular-nums">
              <CostValue cents={result.hiddenMonthlyCents} currency={result.currency} />
            </span>
            {result.assumptions.length > 0 && <> · {result.assumptions[0]}</>}
          </span>
        </div>
      )}
    </div>
  )
}

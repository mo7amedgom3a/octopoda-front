import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import {
  applyCostScenarioV1ArchitecturesArchitectureCostScenarioApplyPost,
  costScenarioV1ArchitecturesArchitectureCostScenarioPost,
  unwrap,
} from '@/shared/api/sdk'
import type { CostScenarioIn, CostScenarioOut, UsageProfileName } from '@/shared/api/sdk'

import { useScenarioStore, type LeverRef, type Scenario } from '../store'

/** Lever edits settle this long before the scenario is priced (dragging a slider stays smooth). */
const DEBOUNCE_MS = 250

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

export interface ScenarioOptions {
  profile?: UsageProfileName
  /** Curves to compute; the first is the main chart. */
  sensitivity?: LeverRef[]
  tornado?: boolean
  range?: boolean
  enabled?: boolean
}

export function scenarioBody(scenario: Scenario, options: ScenarioOptions): CostScenarioIn {
  return {
    profile: options.profile ?? null,
    changes: { services: scenario.services, global: scenario.global },
    sensitivity: (options.sensitivity ?? []).map((ref) => ({
      serviceId: ref.serviceId,
      lever: ref.lever,
    })),
    tornado: options.tornado ?? false,
    range: options.range ?? false,
  }
}

/**
 * The live graph priced under the scenario (`POST …/cost-scenario`, nothing stored). Debounced and
 * holds the previous result while the next one loads, so charts move instead of flashing. `null`
 * when the architecture's region has no prices.
 */
export function useCostScenario(arcId: string, scenario: Scenario, options: ScenarioOptions = {}) {
  // Debounce the serialized body: a fresh object each render would re-arm the timer forever.
  const settled = useDebounced(JSON.stringify(scenarioBody(scenario, options)), DEBOUNCE_MS)
  const body = useMemo(() => JSON.parse(settled) as CostScenarioIn, [settled])
  return useQuery({
    queryKey: keys.costScenario(arcId, body),
    queryFn: async (): Promise<CostScenarioOut | null> => {
      try {
        return await unwrap(
          costScenarioV1ArchitecturesArchitectureCostScenarioPost({
            path: { architecture: arcId },
            body,
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.code === 'OCTO_COST_UNSUPPORTED_REGION') return null
        throw error
      }
    },
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

/**
 * "Apply": usage levers become the architecture's saved assumptions (live cost moves at once);
 * config levers become a proposal to review. The scenario resets once it is applied.
 */
export function useApplyScenario(arcId: string) {
  const qc = useQueryClient()
  const reset = useScenarioStore((s) => s.reset)
  return useMutation({
    mutationFn: (args: { scenario: Scenario; profile?: UsageProfileName; title?: string }) =>
      unwrap(
        applyCostScenarioV1ArchitecturesArchitectureCostScenarioApplyPost({
          path: { architecture: arcId },
          body: {
            profile: args.profile ?? null,
            title: args.title ?? null,
            changes: { services: args.scenario.services, global: args.scenario.global },
          },
          throwOnError: true,
        }),
      ),
    onSuccess: (applied) => {
      reset(arcId)
      void qc.invalidateQueries({ queryKey: keys.liveCost(arcId) })
      void qc.invalidateQueries({ queryKey: ['cost-scenario', arcId] })
      if (applied.proposalId) void qc.invalidateQueries({ queryKey: ['proposals', arcId] })
    },
  })
}

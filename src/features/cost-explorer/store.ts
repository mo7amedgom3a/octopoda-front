import { create } from 'zustand'

export type LeverValue = string | number | boolean

/** The lever a sensitivity curve follows: a service's (`serviceId`) or a workload one (`null`). */
export interface LeverRef {
  serviceId: string | null
  lever: string
}

export interface Scenario {
  /** Lever values keyed by component id (`cmp_…`), then lever key (`instance_type`). */
  services: Record<string, Record<string, LeverValue>>
  /** Workload levers (`requests_per_month`…). */
  global: Record<string, LeverValue>
  /** The lever the main sensitivity chart follows. */
  focus: LeverRef | null
}

const EMPTY: Scenario = { services: {}, global: {}, focus: null }

interface ScenarioState {
  byArc: Record<string, Scenario>
  setLever: (arcId: string, ref: LeverRef, value: LeverValue | undefined) => void
  setFocus: (arcId: string, ref: LeverRef | null) => void
  reset: (arcId: string) => void
}

/**
 * What-if lever values per architecture. Shared by the cost page and the component inspector, so
 * a lever turned in one shows in the other. Session-only: nothing changes until "Apply".
 */
export const useScenarioStore = create<ScenarioState>()((set) => ({
  byArc: {},
  setLever: (arcId, { serviceId, lever }, value) =>
    set((state) => {
      const current = state.byArc[arcId] ?? EMPTY
      let next: Scenario
      if (serviceId === null) {
        const global = { ...current.global }
        if (value === undefined) delete global[lever]
        else global[lever] = value
        next = { ...current, global }
      } else {
        const levers = { ...(current.services[serviceId] ?? {}) }
        if (value === undefined) delete levers[lever]
        else levers[lever] = value
        const services = { ...current.services }
        if (Object.keys(levers).length) services[serviceId] = levers
        else delete services[serviceId]
        next = { ...current, services }
      }
      return { byArc: { ...state.byArc, [arcId]: next } }
    }),
  setFocus: (arcId, focus) =>
    set((state) => ({
      byArc: { ...state.byArc, [arcId]: { ...(state.byArc[arcId] ?? EMPTY), focus } },
    })),
  reset: (arcId) =>
    set((state) => ({
      byArc: { ...state.byArc, [arcId]: { ...EMPTY, focus: state.byArc[arcId]?.focus ?? null } },
    })),
}))

export function useScenario(arcId: string): Scenario {
  return useScenarioStore((s) => s.byArc[arcId] ?? EMPTY)
}

export function changeCount(scenario: Scenario): number {
  return (
    Object.values(scenario.services).reduce((n, levers) => n + Object.keys(levers).length, 0) +
    Object.keys(scenario.global).length
  )
}

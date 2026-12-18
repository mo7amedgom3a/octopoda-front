// Evidence: findings, scans and cost for one version (FE-08). Public API of this feature.
export { EvidenceScreen, type EvidenceSearch } from './components/EvidenceScreen'
export { CostScreen, type CostSearch } from './components/CostScreen'
export { LiveCostCard } from './components/LiveCostCard'
export { QuickChecks } from './components/QuickChecks'
export { liveCostQuery, quickChecksQuery } from './api/queries'
export { byCategory, byComponent, categoryLabel, type CostSlice } from './lib/cost-breakdown'
export { useEstimate, useFindings, useVersions } from './api/hooks'
export { SEVERITIES, isSeverity, type SeverityValue } from './api/queries'
// Pure helpers, unit-tested directly and reused by the canvas badge service.
export { RULE_FIXES, hasOneClickFix, planFix, pointerKey, type FixPlan } from './lib/fixes'
export {
  durationLabel,
  findingLocation,
  findingStatus,
  isRunTerminal,
  isUnpricedRegion,
  runSummaryLine,
  sizeLabel,
  toJobSteps,
} from './lib/presentation'
export { scanStartOf, useFollowScans } from './hooks/useFollowScans'
export { useStartScan } from './api/mutations'

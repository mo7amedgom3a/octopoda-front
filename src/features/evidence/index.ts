// Evidence: findings, scans and cost for one version (FE-08). Public API of this feature.
export { EvidenceScreen, type EvidenceSearch } from './components/EvidenceScreen'
export {
  SEVERITIES,
  isSeverity,
  type SeverityValue,
} from './api/queries'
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

// Insights: org dashboards (overview, cost, security, activity) and the architecture overview.
// Public API of this feature.
export { ArchitectureOverview } from './components/ArchitectureOverview'
export { CostTrend } from './components/CostTrend'
export {
  auditQuery,
  costHistoryQuery,
  orgArchitecturesQuery,
  orgCostQuery,
  orgOverviewQuery,
  orgSecurityQuery,
} from './api/queries'
export { OrgOverview } from './components/OrgOverview'
export { OrgArchitectures } from './components/OrgArchitectures'
export { OrgCost } from './components/OrgCost'
export { OrgSecurity } from './components/OrgSecurity'
export { ActivityScreen } from './components/ActivityScreen'
export type { AuditFilters, OrgArchitectureFilters } from './api/queries'
export { ArchitectureRowStats, ProjectSummary } from './components/ProjectInsights'

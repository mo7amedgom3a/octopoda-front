/**
 * Query keys, `[resource, publicId, params]` (backlog §2). Realtime events invalidate by prefix
 * (`[resource, publicId]`), so every key for one architecture starts the same way.
 */
type Params = Record<string, unknown>

export const keys = {
  me: () => ['me'] as const,
  org: (org: string) => ['org', org] as const,
  projects: (org: string) => ['projects', org] as const,
  project: (projectId: string) => ['project', projectId] as const,
  architectures: (projectId: string) => ['architectures', projectId] as const,
  architecture: (arcId: string) => ['architecture', arcId] as const,
  syncHealth: (projectId: string) => ['sync-health', projectId] as const,
  syncAttempts: (projectId: string, params?: Params) =>
    ['sync-attempts', projectId, params ?? {}] as const,
  adapters: () => ['adapters'] as const,

  view: (arcId: string) => ['view', arcId] as const,
  /** Canvas pages (the tabs); a page's drawing is under `view`. */
  pages: (arcId: string) => ['pages', arcId] as const,
  graph: (arcId: string) => ['graph', arcId] as const,
  layout: (arcId: string) => ['layout', arcId] as const,
  dsl: (arcId: string) => ['dsl', arcId] as const,
  componentUi: (arcId: string, componentId?: string) =>
    (componentId
      ? ['component-ui', arcId, componentId]
      : ['component-ui', arcId]) as readonly string[],
  kindForm: (arcId: string, kind: string) => ['kind-form', arcId, kind] as const,

  /** The curated template gallery (global, not per org). */
  templates: (params?: Params) => ['templates', params ?? {}] as const,
  template: (slug: string) => ['template', slug] as const,

  catalogKinds: () => ['catalog', 'kinds'] as const,
  catalogIcons: (params?: Params) =>
    (params ? ['catalog', 'icons', params] : ['catalog', 'icons']) as readonly unknown[],
  iconPacks: () => ['catalog', 'icon-packs'] as const,

  proposals: (arcId: string, params?: Params) => ['proposals', arcId, params ?? {}] as const,
  proposal: (proposalId: string) => ['proposal', proposalId] as const,
  /** Under `proposal` so proposal events refresh it too. */
  proposalImpact: (proposalId: string) => ['proposal', proposalId, 'impact'] as const,
  changeSet: (changeSetId: string) => ['change-set', changeSetId] as const,
  versions: (arcId: string) => ['versions', arcId] as const,
  /** The infinite timeline; kept apart from the evidence page's plain versions list. */
  versionTimeline: (arcId: string) => ['versions', arcId, 'timeline'] as const,
  versionGraph: (arcId: string, versionId: string) =>
    ['versions', arcId, 'graph', versionId] as const,
  versionDiff: (arcId: string, from: number, to: number) =>
    ['versions', arcId, 'diff', from, to] as const,
  findings: (arcId: string, params?: Params) => ['findings', arcId, params ?? {}] as const,
  findingsDelta: (arcId: string, from: string, to: string) =>
    ['findings', arcId, 'delta', from, to] as const,
  finding: (findingId: string) => ['finding', findingId] as const,
  prComment: (arcId: string, from: string, to: string) =>
    ['versions', arcId, 'pr-comment', from, to] as const,
  /** `versionId` narrows it; the bare prefix invalidates every version's estimate. */
  estimate: (arcId: string, versionId?: string) =>
    (versionId ? ['estimate', arcId, versionId] : ['estimate', arcId]) as readonly unknown[],
  /** Under `estimate` so a new estimate (scan finished) refreshes the trend too. */
  costHistory: (arcId: string, limit: number) => ['estimate', arcId, 'history', limit] as const,
  run: (runId: string) => ['run', runId] as const,
  /** The live head's Terraform (`head`) or a proposal's result; `graph.patched` refreshes both. */
  terraform: (arcId: string, proposalId?: string) =>
    ['terraform', arcId, proposalId ?? 'head'] as const,
  /** The live graph priced now (not stored); refreshed on every `graph.patched`. */
  liveCost: (arcId: string) => ['cost-live', arcId] as const,
  /** A what-if cost scenario over the live graph (levers + analyses); prefix `['cost-scenario', arcId]`. */
  costScenario: (arcId: string, body: unknown) => ['cost-scenario', arcId, body] as const,
  /** Instant security rules over the live graph (or a proposal's graph). */
  quickChecks: (arcId: string, proposalId?: string) =>
    ['checks', arcId, proposalId ?? 'head'] as const,
  costProfiles: () => ['cost-profiles'] as const,
  costModels: () => ['cost-models'] as const,
  scanPolicy: (projectId: string) => ['scan-policy', projectId] as const,
  importJob: (jobId: string) => ['import', jobId] as const,
  gitSyncs: (arcId: string) => ['git-syncs', arcId] as const,
  gitBinding: (arcId: string) => ['git-binding', arcId] as const,
  gitSync: (syncId: string) => ['git-sync', syncId] as const,
  gitComment: (syncId: string) => ['git-comment', syncId] as const,
  gitSources: () => ['git-sources'] as const,
  gitInstallations: (org: string) => ['git-installations', org] as const,
  gitInstallationRepos: (org: string, installation: string) =>
    ['git-installation-repos', org, installation] as const,
  gitPullRequests: (org: string) => ['git-pull-requests', org] as const,
  gitState: (arcId: string) => ['git-state', arcId] as const,
  gitOnboarding: (arcId: string) => ['git-onboarding', arcId] as const,
  /** The caller's sandbox for an architecture (Terminal page). */
  sandbox: (arcId: string) => ['sandbox', arcId] as const,
  /** Every sandbox workspace in a project (the project Workspaces page). */
  workspaces: (projectId: string) => ['workspaces', projectId] as const,

  /** Org dashboards (insights). One prefix, so a switch of org or a refresh clears them all. */
  orgOverview: (org: string) => ['insights', org, 'overview'] as const,
  orgArchitectures: (org: string, params?: Params) =>
    ['insights', org, 'architectures', params ?? {}] as const,
  orgCost: (org: string) => ['insights', org, 'cost'] as const,
  orgSecurity: (org: string) => ['insights', org, 'security'] as const,
  audit: (org: string, params?: Params) => ['audit', org, params ?? {}] as const,

  agents: () => ['agents'] as const,
  /** The chats of one architecture. */
  agentSessions: (arcId: string) => ['agent-sessions', arcId] as const,
  /** The transcript and runs of one agent chat (FE-07). */
  agentSession: (sessionId: string) => ['agent-session', sessionId] as const,

  /** MCP client setup (absolute endpoint + copyable recipes) and the org's API tokens. */
  mcpSetup: () => ['mcp', 'setup'] as const,
  mcpTools: () => ['mcp', 'tools'] as const,
  orgTokens: (org: string) => ['org', org, 'tokens'] as const,
} as const

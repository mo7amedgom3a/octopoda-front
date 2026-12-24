import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { GitScreen } from '@/features/git'
import type {
  AppModulesGitIntegrationApiSchemasConnectIn,
  InstallationOut,
  OnboardingOut,
  PullRequestOut,
  RepositoryOut,
  SourcesOut,
  SyncOut,
  SyncSettingsIn,
  SyncStateOut,
} from '@/shared/api/sdk'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { useSession } from '@/stores/session.store'

import { server } from './msw'

const ORG = 'acme'
const ARC = 'arc_1'
const REPO = 'octopoda-examples/orders-infra'

const SOURCES: SourcesOut = {
  providers: { mock: [REPO, 'octopoda-examples/minimal'] },
  githubConfigured: false,
}

const BINDING: RepositoryOut = {
  provider: 'mock',
  fullName: REPO,
  branch: 'main',
  rootPath: '.',
  rootPaths: ['.'],
  branches: ['main'],
  installation: null,
  architectureId: ARC,
  connectedAt: '2026-12-04T10:00:00Z',
  managedPath: 'octopoda',
  autoPush: true,
  autoApply: true,
  syncBranch: 'octopoda/sync/arc1',
}

const SYNC: SyncOut = {
  id: 'job_1',
  status: 'succeeded',
  verdict: 'warn',
  repository: REPO,
  branch: 'main',
  commitSha: 'a'.repeat(40),
  pullRequest: 77,
  createdAt: '2026-12-04T10:01:00Z',
  report: {
    status: 'succeeded',
    plan: { summary: { add: 25, change: 0, destroy: 0 } },
    import: { proposalId: 'prp_1', coverage: { supported: 20, total: 25 }, unmapped: [] },
    findings: { status: 'passed', summary: { total: 1, high: 1, mapped: 1 }, top: [] },
    agent: {
      status: 'fixed',
      filesChanged: [{ path: 'main.tf', status: 'modified', added: 1, removed: 1 }],
    },
    fixPr: {
      opened: true,
      number: 41,
      url: 'https://github.test/pull/41',
      branch: 'octopoda/repo-fix-1',
    },
    verdict: 'warn',
  },
}

const PULLS: PullRequestOut[] = [
  {
    id: 'pr_1',
    repository: REPO,
    number: 41,
    url: 'https://github.test/pull/41',
    branch: 'octopoda/repo-fix-1',
    baseBranch: 'main',
    state: 'open',
    headSha: 'b'.repeat(40),
    mergeCommitSha: null,
    versionId: null,
    syncId: 'job_1',
    openedAt: '2026-12-04T10:02:00Z',
    updatedAt: '2026-12-04T10:02:00Z',
  },
]

export const INSTALLATION: InstallationOut = {
  id: 'git_1',
  provider: 'github',
  account: 'acme',
  accountType: 'Organization',
  status: 'active',
  boundRepositories: 0,
  createdAt: '2026-12-04T09:00:00Z',
}

const STATE: SyncStateOut = {
  state: 'diverged',
  platformAhead: true,
  gitAhead: true,
  conflict: true,
  head: { versionId: 'ver_3', seq: 3 },
  lastExported: { versionId: 'ver_2', seq: null },
  lastExportedSha: 'c'.repeat(40),
  lastImportedSha: 'd'.repeat(40),
  branchSha: 'e'.repeat(40),
  syncPullRequest: {
    number: 9,
    url: 'https://github.test/pull/9',
    branch: 'octopoda/sync/arc1',
    state: 'open',
  },
  autoApply: {
    status: 'conflict',
    reason: 'conflict',
    message: 'lambda.memory_size changed on both sides',
    paths: ['components/orders/memory_size'],
    proposalId: 'prp_9',
  },
  repository: BINDING,
}

const ONBOARDED: OnboardingOut = {
  id: 'onb_1',
  architectureId: ARC,
  status: 'succeeded',
  path: 'import',
  inventory: {
    hasTerraform: true,
    stacks: [
      { type: 'terraform', root: '.', files: ['main.tf', 'app.tf'], importable: true },
      { type: 'compose', root: '.', files: ['docker-compose.yml'], importable: false },
    ],
  },
  syncId: 'job_1',
  proposalId: 'prp_1',
  report: {
    steps: ['snapshot', 'detect', 'import', 'assess', 'report'].map((step) => ({
      step,
      at: '2026-12-08T10:00:00Z',
    })),
    otherIac: [
      {
        type: 'compose',
        root: '.',
        files: ['docker-compose.yml'],
        usedAs: 'reported, not imported',
      },
    ],
    proposal: { id: 'prp_1' },
    assessment: {
      proposalId: 'prp_1',
      components: 24,
      security: {
        bySeverity: { high: 1, medium: 3 },
        findings: 4,
        introduced: ['high: open SG on `alb`'],
        blocking: 1,
        fixes: [],
      },
      cost: {
        proposedCents: 17046,
        currentCents: 0,
        deltaCents: 17046,
        currency: 'USD',
        levers: ['`orders`: run on Graviton'],
        advice: [],
      },
      reliability: { fixes: ['`orders-db`: enable Multi-AZ'], advice: [] },
      review: { verdict: 'blocked', notes: ['Introduces 1 critical/high security finding(s).'] },
    },
  },
  createdAt: '2026-12-08T10:00:00Z',
  updatedAt: '2026-12-08T10:01:00Z',
}

type Options = {
  binding?: RepositoryOut | null
  syncs?: SyncOut[]
  sources?: SourcesOut
  installations?: InstallationOut[]
  pulls?: PullRequestOut[]
  onBind?: (body: AppModulesGitIntegrationApiSchemasConnectIn) => void
  onPull?: (headers: Headers) => void
  state?: SyncStateOut | null
  onboarding?: OnboardingOut | null
  onOnboard?: (headers: Headers) => void
  onSettings?: (body: SyncSettingsIn) => void
  onPush?: () => void
}

function useHandlers(options: Options = {}) {
  const binding = options.binding === undefined ? BINDING : options.binding
  server.use(
    http.get('*/v1/git/sources', () => HttpResponse.json(options.sources ?? SOURCES)),
    http.get('*/v1/architectures/:arc/git/repository', () =>
      binding
        ? HttpResponse.json(binding)
        : HttpResponse.json(
            { error: { code: 'OCTO_GIT_404_NOT_FOUND', message: 'not found' } },
            { status: 404 },
          ),
    ),
    http.post('*/v1/architectures/:arc/git/repository', async ({ request }) => {
      options.onBind?.((await request.json()) as AppModulesGitIntegrationApiSchemasConnectIn)
      return HttpResponse.json(binding ?? BINDING, { status: 201 })
    }),
    http.get('*/v1/architectures/:arc/git/syncs', () =>
      HttpResponse.json({ data: options.syncs ?? (binding ? [SYNC] : []), nextCursor: null }),
    ),
    http.get('*/v1/orgs/:org/git/syncs/:sync', () => HttpResponse.json(SYNC)),
    http.get('*/v1/orgs/:org/git/syncs/:sync/comment', () =>
      HttpResponse.json({ markdown: '# Report\n\n**Plan** +25' }),
    ),
    http.post('*/v1/architectures/:arc/git/syncs', ({ request }) => {
      options.onPull?.(request.headers)
      return HttpResponse.json(SYNC, { status: 202 })
    }),
    http.get('*/v1/orgs/:org/git/installations', () =>
      HttpResponse.json({ data: options.installations ?? [] }),
    ),
    http.get('*/v1/orgs/:org/git/installations/:id/repositories', () =>
      HttpResponse.json({
        data: [
          { fullName: 'acme/orders-infra', private: true, defaultBranch: 'main', pushedAt: null },
        ],
      }),
    ),
    http.get('*/v1/orgs/:org/git/pull-requests', () =>
      HttpResponse.json({ data: options.pulls ?? [] }),
    ),
    http.get('*/v1/architectures/:arc/git/state', () => {
      const state =
        options.state === undefined
          ? binding
            ? { ...STATE, state: 'in_sync', conflict: false, autoApply: null }
            : null
          : options.state
      return state
        ? HttpResponse.json(state)
        : HttpResponse.json(
            { error: { code: 'OCTO_GIT_404_NOT_FOUND', message: 'not found' } },
            { status: 404 },
          )
    }),
    http.patch('*/v1/architectures/:arc/git/repository', async ({ request }) => {
      const body = (await request.json()) as SyncSettingsIn
      options.onSettings?.(body)
      return HttpResponse.json({ ...(binding ?? BINDING), ...body })
    }),
    http.post('*/v1/architectures/:arc/git/exports', () => {
      options.onPush?.()
      return HttpResponse.json({ status: 'queued', architectureId: ARC }, { status: 202 })
    }),
    http.get('*/v1/architectures/:arc/git/onboarding', () =>
      options.onboarding
        ? HttpResponse.json(options.onboarding)
        : HttpResponse.json(
            { error: { code: 'OCTO_GIT_404_NOT_FOUND', message: 'not found' } },
            { status: 404 },
          ),
    ),
    http.post('*/v1/architectures/:arc/git/onboarding', ({ request }) => {
      options.onOnboard?.(request.headers)
      return HttpResponse.json(
        { ...ONBOARDED, status: 'queued', report: {}, path: null },
        { status: 202 },
      )
    }),
  )
}

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <GitScreen architectureId={ARC} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useSession.setState({
    token: 'dev-token',
    role: 'admin',
    email: 'dev@octopoda.local',
    org: { id: 'org_1', slug: ORG, name: 'Acme' } as never,
  })
})

afterEach(() => {
  useSession.setState({ token: null, role: null, email: null, org: null })
})

describe('git repository page', () => {
  it('binds a mock fixture and shows the bound scope', async () => {
    let body: AppModulesGitIntegrationApiSchemasConnectIn | undefined
    let onboarded: Headers | undefined
    useHandlers({
      binding: null,
      onBind: (value) => (body = value),
      onOnboard: (value) => (onboarded = value),
    })
    const user = userEvent.setup()
    renderScreen()

    expect(await screen.findByText('Connect a repository')).toBeInTheDocument()
    await user.click(screen.getByLabelText('Provider'))
    await user.click(await screen.findByRole('option', { name: 'Mock fixtures' }))
    await user.click(screen.getByLabelText('Fixture repository'))
    await user.click(await screen.findByRole('option', { name: REPO }))
    await user.clear(screen.getByLabelText('Terraform root'))
    await user.type(screen.getByLabelText('Terraform root'), '.')
    await user.click(screen.getByRole('button', { name: 'Bind repository' }))

    await waitFor(() => expect(body).toBeDefined())
    expect(body).toMatchObject({
      provider: 'mock',
      fullName: REPO,
      rootPath: '.',
      branches: ['main'],
    })
    // Binding starts the onboarding right away (one intent key).
    await waitFor(() => expect(onboarded?.get('Idempotency-Key')).toBeTruthy())
  })

  it('reads the bound repository and its sync report', async () => {
    useHandlers()
    renderScreen()

    const binding = await screen.findByTestId('git-binding')
    expect(within(binding).getByText(REPO)).toBeInTheDocument()
    expect(within(binding).getByText(/branches/)).toHaveTextContent('main')

    expect(await screen.findByTestId('git-sync-list')).toBeInTheDocument()
    const report = await screen.findByTestId('git-sync-report')
    expect(within(report).getByText('fixed')).toBeInTheDocument()
    expect(within(report).getByText('main.tf (+1/-1)')).toBeInTheDocument()
    expect(
      within(report).getByRole('link', { name: /#41 on octopoda\/repo-fix-1/ }),
    ).toHaveAttribute('href', 'https://github.test/pull/41')
  })

  it('shows the pull request list', async () => {
    useHandlers({ pulls: PULLS })
    renderScreen()
    const pulls = await screen.findByTestId('git-pulls')
    expect(within(pulls).getByText(/octopoda\/repo-fix-1/)).toBeInTheDocument()
    expect(within(pulls).getByText('open')).toBeInTheDocument()
  })

  it('pulls now with an idempotency key', async () => {
    let headers: Headers | undefined
    useHandlers({ onPull: (value) => (headers = value) })
    const user = userEvent.setup()
    renderScreen()

    await user.click(await screen.findByRole('button', { name: /Pull now/ }))
    await waitFor(() => expect(headers?.get('Idempotency-Key')).toBeTruthy())
  })

  it('renders the PR comment tab', async () => {
    useHandlers()
    const user = userEvent.setup()
    renderScreen()
    await screen.findByTestId('git-sync-report')
    await user.click(screen.getByRole('button', { name: 'PR comment' }))
    expect(await screen.findByText(/Plan/)).toBeInTheDocument()
  })

  it('offers the GitHub installation picker when the App is configured', async () => {
    useHandlers({
      binding: null,
      sources: { ...SOURCES, githubConfigured: true },
      installations: [{ ...INSTALLATION }],
    })
    renderScreen()
    await screen.findByText('Connect a repository')
    await waitFor(() => expect(screen.getByLabelText('Installation')).toBeInTheDocument())
  })

  it('tells a viewer that an admin connects the repository', async () => {
    useSession.setState({ role: 'viewer' })
    useHandlers({ binding: null })
    renderScreen()
    expect(await screen.findByText(/An admin connects one/)).toBeInTheDocument()
  })

  it('shows a diverged sync: the state, the sync PR and the conflicting proposal', async () => {
    useHandlers({ state: STATE })
    renderScreen()
    const card = await screen.findByTestId('git-sync-state')
    expect(within(card).getByTestId('git-state-badge')).toHaveTextContent('Diverged')
    expect(within(card).getByRole('link', { name: 'Sync pull request #9' })).toHaveAttribute(
      'href',
      'https://github.test/pull/9',
    )
    const outcome = within(card).getByTestId('git-auto-apply')
    expect(outcome).toHaveTextContent('both changed the same setting since the last push')
    expect(outcome).not.toHaveTextContent('changed on both sides') // the raw API message stays out
    expect(within(outcome).getByRole('link', { name: 'Review prp_9' })).toHaveAttribute(
      'href',
      `/architectures/${ARC}?proposal=prp_9`,
    )
    expect(within(card).getByText('cccccc' + 'c')).toBeInTheDocument() // last pushed, short sha
  })

  it('lists accepted changes the person still has to make in their own Terraform', async () => {
    useHandlers({
      state: {
        ...STATE,
        ownCode: [
          {
            address: 'aws_db_instance.orders',
            root: '.',
            action: 'update',
            settings: [
              { key: 'deletion_protection', value: 'true' },
              { key: 'password', value: null },
            ],
          },
          { address: 'aws_sqs_queue.old', root: '.', action: 'delete', settings: [] },
        ],
      },
    })
    renderScreen()
    const list = await screen.findByTestId('git-own-code')
    expect(list).toHaveTextContent('To change in your own Terraform (2)')
    expect(list).toHaveTextContent('deletion_protection = true')
    expect(list).toHaveTextContent('password = (value not shown)')
    expect(list).toHaveTextContent('aws_sqs_queue.old · remove it')
  })

  it('toggles auto-apply and pushes now', async () => {
    let settings: SyncSettingsIn | undefined
    let pushed = false
    useHandlers({ onSettings: (value) => (settings = value), onPush: () => (pushed = true) })
    const user = userEvent.setup()
    renderScreen()
    const card = await screen.findByTestId('git-sync-state')
    await user.click(within(card).getByLabelText('Auto-apply clean merges'))
    await waitFor(() => expect(settings).toEqual({ autoApply: false }))
    await user.click(within(card).getByRole('button', { name: /Push now/ }))
    await waitFor(() => expect(pushed).toBe(true))
  })

  it('lets an engineer push but not change the sync settings', async () => {
    useSession.setState({ role: 'engineer' })
    useHandlers()
    renderScreen()
    const card = await screen.findByTestId('git-sync-state')
    expect(within(card).getByLabelText('Auto-push applied versions')).toBeDisabled()
    expect(within(card).getByRole('button', { name: /Push now/ })).toBeEnabled()
  })

  it('renders the onboarding report: inventory, proposal and assessment', async () => {
    useHandlers({ onboarding: ONBOARDED })
    renderScreen()
    const panel = await screen.findByTestId('git-onboarding')
    expect(within(panel).getByText('Terraform imported')).toBeInTheDocument()
    expect(within(panel).getByTestId('git-inventory')).toHaveTextContent('terraform')
    expect(within(panel).getByTestId('git-inventory')).toHaveTextContent('2 files · imported')
    expect(within(panel).getByTestId('git-inventory')).toHaveTextContent('compose')
    expect(within(panel).getByRole('link', { name: 'prp_1' })).toHaveAttribute(
      'href',
      `/architectures/${ARC}?proposal=prp_1`,
    )
    const result = within(panel).getByTestId('git-assessment')
    expect(within(result).getByText('Blocked')).toBeInTheDocument()
    expect(within(result).getByText('$170.46')).toBeInTheDocument()
    expect(within(result).getByText('`orders-db`: enable Multi-AZ')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Run again' })).toBeInTheDocument()
  })

  it('sends the person to the agent panel when the design waits for answers', async () => {
    useHandlers({
      onboarding: {
        ...ONBOARDED,
        status: 'waiting',
        path: 'design',
        proposalId: null,
        agentSessionId: 'ses_7',
        report: {
          steps: ['snapshot', 'detect', 'design'].map((step) => ({
            step,
            at: '2026-12-08T10:00:00Z',
          })),
        },
      },
    })
    renderScreen()
    const panel = await screen.findByTestId('git-onboarding')
    expect(within(panel).getByRole('link', { name: /Answer them/ })).toHaveAttribute(
      'href',
      `/architectures/${ARC}/agent?session=ses_7`,
    )
    expect(
      within(panel).getByText('Waiting for your answers to the design questions'),
    ).toBeInTheDocument()
    expect(
      within(panel).queryByRole('button', { name: /Run again|Onboard/ }),
    ).not.toBeInTheDocument()
  })

  it('offers to onboard a bound repository that was never onboarded', async () => {
    let onboarded: Headers | undefined
    useHandlers({ onOnboard: (value) => (onboarded = value) })
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Onboard repository' }))
    await waitFor(() => expect(onboarded?.get('Idempotency-Key')).toBeTruthy())
  })
})

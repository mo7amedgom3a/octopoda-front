import { expect, test } from '@playwright/test'

import {
  bindLocalRepository,
  call,
  LOCAL_GITHUB,
  NEEDS_LOCAL_GITHUB,
  openStudio,
  seedArchitecture,
} from './helpers'

const REPO = 'octopoda-examples/orders-infra'

/**
 * Git phase 3 (G7): bind a repository → onboarding (import, then assessment) → two-way sync state
 * → the sync-health timeline. Mock provider: a fixture repository, no GitHub. Nothing is applied.
 */
test('git: connect → onboarding report → sync state → sync health', async ({
  browser,
  request,
}) => {
  // The assessment scans the head and the proposal in the sandbox.
  test.setTimeout(300_000)
  const s = await seedArchitecture(request, 'git3')
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 1100 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)
  await page.getByRole('link', { name: 'Git', exact: true }).click()

  // Bind the fixture repository: onboarding starts on its own.
  const connect = page.getByTestId('git-connect')
  await expect(connect).toBeVisible()
  await page.getByLabel('Provider').click()
  await page.getByRole('option', { name: 'Mock fixtures' }).click()
  await page.getByLabel('Fixture repository').click()
  await page.getByRole('option', { name: REPO }).click()
  await page.getByRole('button', { name: 'Bind repository' }).click()

  const onboarding = page.getByTestId('git-onboarding')
  await expect(onboarding).toBeVisible()
  await expect(onboarding.getByTestId('git-onboarding-steps')).toContainText('Read the repository')
  // Terraform at the root: the import path, then the assessment, then the report.
  await expect(onboarding.getByText('Terraform imported')).toBeVisible({ timeout: 60_000 })
  await expect(onboarding.getByRole('button', { name: 'Run again' })).toBeVisible({
    timeout: 240_000,
  })
  await expect(onboarding.getByTestId('git-inventory')).toContainText('terraform')
  const proposal = onboarding.getByRole('link', { name: /^prp_/ })
  await expect(proposal).toBeVisible()
  await expect(onboarding).toContainText('Nothing was applied')
  await expect(
    onboarding.getByTestId('git-assessment').or(onboarding.getByText(/did not run/)),
  ).toBeVisible()

  // Two-way state: the first import waits for a person (never auto-applied).
  const state = page.getByTestId('git-sync-state')
  await expect(state.getByTestId('git-state-badge')).toHaveText('Git ahead')
  const outcome = state.getByTestId('git-auto-apply')
  await expect(outcome).toContainText(
    'the first import of a repository is always reviewed by a person',
  )
  await expect(outcome.getByRole('link', { name: /^Review prp_/ })).toBeVisible()
  await expect(state.getByLabel('Auto-apply clean merges')).toBeChecked()

  // The sync-health page shows the same state and the sync timeline.
  await page.getByRole('link', { name: 'Sync health', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sync health' })).toBeVisible()
  await expect(page.getByTestId('git-sync-timeline')).toContainText('held for review')
  await expect(page.getByTestId('git-state-badge')).toHaveText('Git ahead')

  // Accept the import: these components are now defined in the person's own Terraform, which the
  // platform never edits. Changing one asks first, and Cancel changes nothing.
  const git = `/v1/architectures/${s.arcId}/git/onboarding`
  const { proposalId } = await (await request.get(git, { headers: s.headers })).json()
  const accepted = await request.post(`/v1/proposals/${proposalId}/accept`, {
    headers: s.headers,
    data: {},
  })
  expect(accepted.ok()).toBe(true)
  const graph = async () =>
    (await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })).json()
  const before = await graph()
  const fn = before.components.find((c: { kind: string }) => c.kind === 'aws_lambda_function')
  await page.goto(`/architectures/${s.arcId}/components/${fn.id}`)
  const record = page.getByTestId('component-record')
  await record.getByLabel('Name', { exact: true }).fill('renamed-here')
  await record.getByRole('button', { name: /^Save/ }).click()
  const ask = page.getByTestId('own-code-dialog')
  await expect(ask).toContainText(`${fn.name} is defined in your repository`)
  await expect(ask).toContainText('aws_lambda_function.')
  await ask.getByRole('button', { name: 'Cancel' }).click()
  expect((await graph()).revision).toBe(before.revision)
  await record.getByRole('button', { name: /^Save/ }).click()
  await ask.getByRole('button', { name: 'Change it here' }).click()
  await expect.poll(async () => (await graph()).revision).toBe(before.revision + 1)
})

/**
 * E2E-LOOP-01, the write-back half, against the local GitHub: a push opens the sync pull request,
 * closing it puts the platform ahead again, re-opening restores it, and re-pulling the same commit
 * never makes a second proposal.
 */
test('git: push → close → re-open the sync pull request, and re-pull without duplicates', async ({
  browser,
  request,
}) => {
  test.skip(!LOCAL_GITHUB, NEEDS_LOCAL_GITHUB)
  test.setTimeout(300_000)
  const s = await seedArchitecture(request, 'git4')
  const repository = await bindLocalRepository(request, s)
  const base = `/v1/architectures/${s.arcId}`
  type State = {
    state: string
    lastExportedSha: string | null
    syncPullRequest: { number: number; state: string } | null
  }
  const state = () => call<State>(request, s, 'GET', `${base}/git/state`)

  /** Pull the branch and wait for the import's proposal. */
  const pull = async () => {
    const started = await call<{ id: string }>(request, s, 'POST', `${base}/git/syncs`)
    type Sync = { id: string; status: string; report: { import?: { proposalId: string | null } } }
    let sync: Sync | undefined
    await expect
      .poll(
        async () => {
          const page = await call<{ data: Sync[] }>(request, s, 'GET', `${base}/git/syncs`)
          sync = page.data.find((item) => item.id === started.id)
          return sync?.status
        },
        { timeout: 90_000, intervals: [1000] },
      )
      .toBe('succeeded')
    return sync!.report.import!.proposalId
  }

  // 1 · The same commit twice: one proposal, not two.
  const proposal = await pull()
  expect(proposal).toMatch(/^prp_/)
  expect(await pull()).toBe(proposal)
  const proposals = await call<{ data: unknown[] }>(request, s, 'GET', `${base}/proposals`)
  expect(proposals.data).toHaveLength(1)
  await call(request, s, 'POST', `/v1/proposals/${proposal}/accept`)

  // 2 · Something only the platform has, pushed from the studio.
  const graph = await call<{ revision: number }>(request, s, 'GET', `${base}/graph`)
  await call(request, s, 'POST', `${base}/ui/actions`, {
    baseRevision: graph.revision,
    actions: [{ type: 'add', kind: 'aws_sqs_queue', ref: 'q', name: 'audit', handle: 'audit' }],
  })
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 1100 } })
  ).newPage()
  await openStudio(page, s.session, `${s.arcId}/git`)
  const card = page.getByTestId('git-sync-state')
  await card.getByRole('button', { name: 'Push now' }).click()
  await expect
    .poll(async () => (await state()).syncPullRequest?.state, {
      timeout: 90_000,
      intervals: [1000],
    })
    .toBe('open')
  const pushed = await state()
  const number = pushed.syncPullRequest!.number
  const opened = await repository.pull(number)
  const touched = [...opened.files.added, ...opened.files.modified, ...opened.files.removed]
  expect(touched.length).toBeGreaterThan(0)
  expect(touched.filter((path) => !path.startsWith('octopoda/'))).toEqual([])

  // 3 · Closed without merging: git does not hold the version, and the studio says so.
  await repository.decide(number, 'close')
  await expect.poll(async () => (await state()).syncPullRequest?.state).toBe('closed')
  expect((await state()).lastExportedSha).not.toBe(pushed.lastExportedSha)
  await page.reload()
  await expect(card.getByTestId('git-state-badge')).toHaveText('Platform ahead')
  await expect(card.getByTestId('git-sync-pr')).toContainText('closed')

  // 4 · Re-opened: the same version waits for review again.
  await repository.decide(number, 'reopen')
  await expect.poll(async () => (await state()).lastExportedSha).toBe(pushed.lastExportedSha)
})

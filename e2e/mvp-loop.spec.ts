import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'

import { expect, type Page, test } from '@playwright/test'

import {
  bindLocalRepository,
  call,
  editorText,
  LOCAL_GITHUB,
  NEEDS_LOCAL_GITHUB,
  openStudio,
  seedArchitecture,
  setEditorText,
} from './helpers'

const QUEUE = 'orders-events'
const NEW_LINES = `
sqs ${QUEUE} message_retention_seconds=345600 name=${QUEUE}
orders -> ${QUEUE} : publishes_to [sqs:SendMessage]
`

interface Component {
  id: string
  handle: string
  overrides: Record<string, unknown>
}
interface Version {
  id: string
  seq: number
  graphHash: string
}
interface State {
  state: string
  head: { versionId: string; seq: number } | null
  lastExported: { versionId: string } | null
  syncPullRequest: { number: number; state: string } | null
  ownCode?: { address: string; action: string }[]
}

// A label that changed fails its own step at once instead of using up the test's time.
test.use({ actionTimeout: 15_000 })

const sha256 = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)

/**
 * E2E-LOOP-02, the whole product loop on the isolated stack (`make mvp-loop` in octopoda-backend):
 * import → accept → edit `.octo` → scan → agent → accept → pull request → merge → in sync.
 * Real scans and plans in the sandbox; a scripted agent; a local GitHub. Nothing is applied to a
 * cloud. Each step's ids and hashes go to `evidence/mvp-loop.json` (no tokens, no file contents).
 */
test('MVP loop: a repository goes through the platform and back', async ({ browser, request }) => {
  test.skip(!LOCAL_GITHUB, NEEDS_LOCAL_GITHUB)
  test.setTimeout(480_000)
  const s = await seedArchitecture(request, 'loop', {
    project: 'Orders',
    architecture: 'Orders platform',
    region: 'us-east-1', // the region with full prices
  })
  const repository = await bindLocalRepository(request, s, { bind: false })
  const base = `/v1/architectures/${s.arcId}`
  const graph = () =>
    call<{ revision: number; components: Component[] }>(request, s, 'GET', `${base}/graph`)
  const versions = async () =>
    (await call<{ data: Version[] }>(request, s, 'GET', `${base}/versions`)).data
  const state = () => call<State>(request, s, 'GET', `${base}/git/state`)

  const steps: Record<string, unknown>[] = []
  const startedAt = Date.now()
  const record = (step: string, facts: Record<string, unknown>) =>
    steps.push({ step, atSeconds: Math.round((Date.now() - startedAt) / 1000), ...facts })

  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1100 } })
  ).newPage()
  /** A picture per step: the fallback when a live demo fails (docs/demo-transcript.md). */
  const picture = (name: string) => page.screenshot({ path: `evidence/${name}.png` })

  // 1 · Import: the repository is read, planned and turned into one proposal; nothing is applied.
  await openStudio(page, s.session, `${s.arcId}/git`)
  await page.getByLabel('Installation').click()
  await page.getByRole('option', { name: /\(active\)$/ }).click()
  await page.getByLabel('Repository', { exact: true }).click()
  await page.getByRole('option', { name: repository.fullName }).click()
  await page.getByRole('button', { name: 'Bind repository' }).click()
  const onboarding = page.getByTestId('git-onboarding')
  await expect(onboarding.getByRole('button', { name: 'Run again' })).toBeVisible({
    timeout: 150_000,
  })
  await expect(onboarding).toContainText('Nothing was applied')
  expect((await graph()).components).toHaveLength(0)
  const { proposalId } = await call<{ proposalId: string }>(
    request,
    s,
    'GET',
    `${base}/git/onboarding`,
  )
  await picture('1-import')
  record('import', { repository: repository.fullName, commit: repository.commitSha, proposalId })

  // 2 · Review and accept: the first version.
  await accept(page, s.arcId, proposalId)
  await page.goto(`/architectures/${s.arcId}`)
  await expect(page.getByTestId('node-orders').first()).toBeVisible()
  await page.getByRole('button', { name: 'Fit View' }).click()
  await page.waitForLoadState('networkidle')
  await picture('2-first-version')
  await expect.poll(async () => (await versions()).length).toBe(1)
  const imported = await graph()
  expect(imported.components.map((c) => c.handle)).toEqual(
    expect.arrayContaining(['orders', 'orders-db', 'orders-api', 'orders-queue']),
  )
  const v1 = (await versions())[0]!
  record('accept-import', { version: v1.id, graphHash: v1.graphHash, components: 24 })
  expect(imported.components).toHaveLength(24)

  // 3 · Edit the architecture as code.
  await page.goto(`/architectures/${s.arcId}/code`)
  const code = page.getByTestId('code-view')
  await expect.poll(() => editorText(page)).toContain('lambda orders')
  await setEditorText(page, (await editorText(page)) + NEW_LINES)
  // The queue and its connection.
  await expect(code.getByLabel('2 added, 0 changed, 0 removed')).toBeVisible()
  await code.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(async () => (await versions()).length).toBe(2)
  const v2 = (await versions())[0]!
  const queue = (await graph()).components.find((c) => c.handle === QUEUE)!
  expect(queue.overrides.message_retention_seconds).toBe(345600)
  await picture('3-edit-octo')
  record('edit-octo', { version: v2.id, graphHash: v2.graphHash, component: queue.id })

  // 4 · Scan that version: a finding names the component it is about.
  await page.goto(`/architectures/${s.arcId}/evidence`)
  // New versions are scanned on their own; a person can also start one.
  const runScan = page.getByRole('button', { name: 'Run scan' })
  await expect(runScan.or(page.getByRole('button', { name: 'Scanning…' }))).toBeVisible()
  if (await runScan.isVisible()) await runScan.click()
  type Finding = { id: string; ruleId: string; componentId: string | null; runId: string }
  const findings = () =>
    call<{ data: Finding[]; summary: { total: number; unmapped: number } }>(
      request,
      s,
      'GET',
      `${base}/findings?version=${v2.id}&limit=100`,
    )
  const onQueue = async () =>
    (await findings()).data.find((f) => f.ruleId === 'CKV_AWS_27' && f.componentId === queue.id)
  await expect.poll(onQueue, { timeout: 120_000, intervals: [1000] }).toBeTruthy()
  const { summary } = await findings()
  // Only the IAM policy document's rules have no component of their own to point at.
  expect(summary.unmapped).toBeLessThanOrEqual(3)
  const row = page
    .getByRole('row')
    .filter({ hasText: 'CKV_AWS_27' })
    .filter({ has: page.getByRole('button', { name: QUEUE, exact: true }) })
  await expect(row).toBeVisible({ timeout: 20_000 })
  await picture('4-scan')
  record('scan', { run: (await onQueue())!.runId, findings: summary })

  // 5 · Ask the agent; it proposes, and a person accepts.
  await page.goto(`/architectures/${s.arcId}/agent`)
  await page.getByRole('button', { name: /^Agent: / }).click()
  await page.getByRole('menuitem', { name: /Security/ }).click()
  await page.getByLabel('Message the agent').fill('Fix the open security findings')
  await page.getByRole('button', { name: 'Send message' }).click()
  const card = page.getByTestId('agent-proposal')
  await expect(card).toHaveCount(1, { timeout: 120_000 })
  expect(await versions()).toHaveLength(2) // the agent changed nothing by itself
  await card.getByRole('button', { name: 'Review proposal' }).click()
  await expect(page).toHaveURL(/[?&]proposal=prp_/)
  await expect(page.getByTestId('ghost-canvas').locator('[data-diff]').first()).toBeVisible()
  await picture('5-agent-proposal')
  const agentProposal = new URL(page.url()).searchParams.get('proposal')
  await page.getByTestId('proposal-detail').getByRole('button', { name: 'Accept proposal' }).click()
  await expect.poll(async () => (await versions()).length).toBe(3)
  const v3 = (await versions())[0]!
  const fixed = await graph()
  const override = (handle: string, key: string) =>
    fixed.components.find((c) => c.handle === handle)?.overrides[key]
  expect(override(QUEUE, 'sqs_managed_sse_enabled')).toBe(true)
  expect(override('orders-db', 'deletion_protection')).toBe(true)
  record('agent', { proposalId: agentProposal, version: v3.id, graphHash: v3.graphHash })

  // 6 · Push: one pull request, inside the managed folder only, with its plan and what is left.
  await page.goto(`/architectures/${s.arcId}/git`)
  const sync = page.getByTestId('git-sync-state')
  await sync.getByRole('button', { name: 'Push now' }).click()
  await expect
    .poll(async () => (await state()).lastExported?.versionId, {
      timeout: 120_000,
      intervals: [1000],
    })
    .toBe(v3.id)
  const number = (await state()).syncPullRequest!.number
  const pull = await repository.pull(number)
  const touched = [...pull.files.added, ...pull.files.modified, ...pull.files.removed]
  expect(touched).toContain('octopoda/main.tf')
  expect(touched.filter((path) => !path.startsWith('octopoda/'))).toEqual([])
  expect(pull.title).toContain(`v${v3.seq}`)
  // The plan ran credential-free: a render that does not validate is never pushed.
  expect(pull.body).toContain('**Plan (credential-free):** add 1, change 0, destroy 0.')
  expect(pull.body).toContain('Not in this pull request')
  expect(pull.body).toContain('`aws_db_instance.orders`')
  await page.reload()
  await expect(sync.getByTestId('git-own-code')).toContainText('aws_db_instance.orders')
  await expect(sync.getByRole('link', { name: `Sync pull request #${number}` })).toBeVisible()
  const pushedFiles = await repository.files(pull.head.ref)
  await picture('6-pull-request')
  record('pull-request', {
    number,
    head: pull.head.sha,
    files: touched.length,
    terraformHash: sha256(
      Object.entries(pushedFiles).filter(([path]) => path.startsWith('octopoda/')),
    ),
  })

  // 7 · A person merges it on GitHub.
  await page.goto(pull.html_url)
  await picture('7-merge')
  await page.getByRole('button', { name: /^Merge/ }).click()
  await expect.poll(async () => (await repository.pull(number)).merged).toBe(true)
  await expect
    .poll(async () => (await state()).state, { timeout: 150_000, intervals: [1000] })
    .toBe('in_sync')

  // 8 · Sync health is current, and the merge took nothing back that a person had accepted.
  await page.goto(`/architectures/${s.arcId}/sync-health`)
  await expect(page.getByTestId('git-state-badge')).toHaveText('In sync')
  expect((await versions())[0]!.id).toBe(v3.id)
  const after = await graph()
  expect(sha256(after.components)).toBe(sha256(fixed.components))
  const proposals = await call<{ data: { status: string }[] }>(
    request,
    s,
    'GET',
    `${base}/proposals`,
  )
  expect(proposals.data.map((p) => p.status)).toEqual(['accepted', 'accepted'])
  const final = await state()
  const merged = await repository.pull(number)
  await picture('8-in-sync')
  record('merge', {
    commit: merged.merge_commit_sha,
    syncState: final.state,
    leftInOwnCode: final.ownCode?.map((change) => change.address),
  })

  mkdirSync('evidence', { recursive: true })
  const report = {
    spec: 'E2E-LOOP-02',
    code: process.env.OCTO_CODE_DIGEST ?? null, // the release gate refuses evidence of other code
    finishedAt: new Date().toISOString(),
    result: 'passed',
  }
  writeFileSync('evidence/mvp-loop.json', JSON.stringify({ ...report, steps }, null, 2) + '\n')
})

async function accept(page: Page, arcId: string, proposalId: string) {
  await page.goto(`/architectures/${arcId}?proposal=${proposalId}`)
  const detail = page.getByTestId('proposal-detail')
  await detail.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByText(/now at revision \d+/)).toBeVisible()
}

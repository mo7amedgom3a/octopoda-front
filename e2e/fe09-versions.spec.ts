/**
 * W8 part 1 for FE-09. Three versions are applied through the real warehouse API, then the page
 * compares them, draws the union as ghosts, reports the findings delta and restores as a proposal.
 */
import { type APIRequestContext, expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

type Seeded = Awaited<ReturnType<typeof seedArchitecture>>

type Graph = {
  revision: number
  components: Record<string, { id: string; handle: string; name: string }>
  connections: Record<string, { id: string; fromId: string; toId: string }>
}

async function graphOf(request: APIRequestContext, s: Seeded): Promise<Graph> {
  const graph = await (
    await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })
  ).json()
  return {
    revision: graph.revision,
    components: Object.fromEntries(
      Object.values(
        graph.components as Record<string, { id: string; handle: string; name: string }>,
      ).map((component) => [component.handle, component]),
    ),
    connections: graph.connections,
  }
}

async function apply(request: APIRequestContext, s: Seeded, baseRevision: number, ops: unknown[]) {
  const response = await request.post(`/v1/architectures/${s.arcId}/change-sets`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: { baseRevision, source: { component: 'canvas' }, ops },
  })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()) as { revision: number }
}

test('W8: compare two versions, see the findings delta, and restore as a proposal', async ({
  browser,
  request,
}) => {
  test.setTimeout(90_000)
  const s = await seedArchitecture(request, 'fe09')

  // v1: a lambda writes to a bucket.
  await apply(request, s, 0, [
    {
      op: 'component.add',
      component: { tempId: 'o', handle: 'orders', name: 'orders', kind: 'aws_lambda_function' },
    },
    {
      op: 'component.add',
      component: { tempId: 'b', handle: 'old-bucket', name: 'old-bucket', kind: 'aws_s3_bucket' },
    },
    { op: 'edge.add', edge: { tempId: 'e1', fromId: 'o', toId: 'b', intent: 'writes_to' } },
  ])

  // v2: replace the bucket with a cache.
  const v2 = await graphOf(request, s)
  await apply(request, s, v2.revision, [
    {
      op: 'component.add',
      component: { tempId: 'c', handle: 'cache', name: 'cache', kind: 'aws_s3_bucket' },
    },
    {
      op: 'edge.add',
      edge: { tempId: 'e2', fromId: v2.components.orders!.id, toId: 'c', intent: 'writes_to' },
    },
    { op: 'component.remove', targetId: v2.components['old-bucket']!.id },
  ])

  // v3: swap the cache for a queue and change the lambda.
  const v3 = await graphOf(request, s)
  await apply(request, s, v3.revision, [
    {
      op: 'component.add',
      component: { tempId: 'q', handle: 'queue', name: 'queue', kind: 'aws_sqs_queue' },
    },
    {
      op: 'edge.add',
      edge: { tempId: 'e3', fromId: v3.components.orders!.id, toId: 'q', intent: 'publishes_to' },
    },
    {
      op: 'component.update',
      targetId: v3.components.orders!.id,
      path: '/overrides/timeout',
      value: 45,
    },
    { op: 'component.remove', targetId: v3.components.cache!.id },
  ])

  const page = await (
    await browser.newContext({
      viewport: { width: 1500, height: 1100 },
      permissions: ['clipboard-read', 'clipboard-write'],
    })
  ).newPage()
  await openStudio(page, s.session, s.arcId)
  await page.getByRole('link', { name: 'Versions' }).click()
  await expect(page.getByRole('heading', { name: 'Versions' })).toBeVisible()

  const timeline = page.getByTestId('version-timeline')
  await expect(timeline.getByRole('button', { name: /v3/ })).toBeVisible()
  await expect(timeline.getByRole('button', { name: /v2/ })).toBeVisible()
  await expect(timeline.getByRole('button', { name: /v1/ })).toBeVisible()

  // The evidence page caches its own plain version list under the same resource prefix; going
  // there and back must not turn the infinite timeline into the wrong data shape.
  await page.getByRole('link', { name: 'Security' }).click()
  await expect(page.getByRole('heading', { name: 'Security' })).toBeVisible()
  await page.getByRole('link', { name: 'Versions' }).click()
  await expect(page.getByTestId('version-timeline')).toBeVisible()

  // Default: v2 → v3, with all three ghost kinds on the canvas and in the list.
  const compare = page.getByTestId('version-compare')
  await expect(compare).toContainText('v2')
  await expect(compare).toContainText('v3')
  const canvas = page.getByTestId('version-canvas')
  await expect(canvas.getByTestId('node-queue').locator('[data-diff="added"]')).toBeVisible()
  await expect(canvas.getByTestId('node-orders').locator('[data-diff="changed"]')).toBeVisible()
  await expect(canvas.getByTestId('node-cache').locator('[data-diff="removed"]')).toBeVisible()

  const diff = page.getByTestId('version-diff')
  await expect(diff).toContainText('queue')
  await expect(diff).toContainText('orders')
  await expect(diff).toContainText('cache')
  await expect(diff).toContainText('Added')
  await expect(diff).toContainText('Changed')
  await expect(diff).toContainText('Removed')
  // Connections are resolved through the version graph (public endpoint ids), not raw UUIDs.
  await expect(
    diff.getByTestId('diff-connection').filter({ hasText: 'queue' }).first(),
  ).toContainText('orders')

  // The head cannot be "restored": the button is disabled before selecting an older target.
  await expect(page.getByRole('button', { name: /Restore v3/ })).toBeDisabled()

  // No scans yet: the delta says so instead of implying zero findings.
  await expect(page.getByTestId('findings-delta')).toContainText('Not scanned yet')

  // W8 part 2: the PR comment a pull request between the two versions would carry (FE-11).
  const comment = page.getByTestId('pr-comment')
  await expect(comment).toContainText('Components added')
  await expect(comment).toContainText('queue')
  await expect(comment).toContainText('Not scanned yet')
  await comment.getByRole('button', { name: 'markdown', exact: true }).click()
  await expect(comment.getByTestId('pr-comment-markdown')).toContainText('| Changes | Count |')
  await comment.getByRole('button', { name: 'Copy markdown' }).click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('### ')

  // A complete delta (stubbed; real scans take a minute) lists new and fixed findings.
  const completeDelta = {
    architectureId: s.arcId,
    fromVersion: {
      versionId: 'ver_1',
      seq: 1,
      label: 'v1',
      scanned: true,
      runId: 'run_1',
      runStatus: 'passed',
    },
    toVersion: {
      versionId: 'ver_3',
      seq: 3,
      label: 'v3',
      scanned: true,
      runId: 'run_3',
      runStatus: 'passed',
    },
    complete: true,
    truncated: false,
    new: [
      {
        id: 'fnd_new',
        ruleId: 'CKV_AWS_19',
        tool: 'checkov',
        severity: 'high',
        title: 'Bucket should be encrypted',
        message: 'No server-side encryption.',
        componentId: null,
        connectionId: null,
        file: 'main.tf',
        line: 3,
        frameworks: [],
        status: 'open',
        firstSeenAt: '2026-12-02T00:00:00Z',
        lastSeenAt: '2026-12-02T00:00:00Z',
        versionId: 'ver_3',
        runId: 'run_3',
        orphanedAt: null,
        waiver: null,
      },
    ],
    fixed: [
      {
        id: 'fnd_fixed',
        ruleId: 'CKV_AWS_157',
        tool: 'checkov',
        severity: 'low',
        title: 'Network ACL is open',
        message: 'Open egress.',
        componentId: null,
        connectionId: null,
        file: 'main.tf',
        line: 9,
        frameworks: [],
        status: 'fixed',
        firstSeenAt: '2026-12-01T00:00:00Z',
        lastSeenAt: '2026-12-01T00:00:00Z',
        versionId: 'ver_1',
        runId: 'run_1',
        orphanedAt: null,
        waiver: null,
      },
    ],
    newBySeverity: { high: 1 },
    fixedBySeverity: { low: 1 },
    unchanged: 2,
    waived: 0,
  }
  await page.route('**/v1/architectures/*/findings/delta*', (route) =>
    route.fulfill({ json: completeDelta }),
  )

  // Compare v1 → v3 via the From select (the URL keeps the pair).
  await page.getByLabel('From version').click()
  await page.getByRole('option', { name: 'v1', exact: true }).click()
  await expect(page).toHaveURL(/[?&]from=ver_/)
  await expect(canvas.getByTestId('node-old-bucket').locator('[data-diff="removed"]')).toBeVisible()
  await expect(canvas.getByTestId('node-queue').locator('[data-diff="added"]')).toBeVisible()

  // The pair is a deep link: a reload restores v1 → v3 from the URL.
  await page.reload()
  await expect(page.getByLabel('From version')).toContainText('v1')
  await expect(
    page
      .getByTestId('version-canvas')
      .getByTestId('node-old-bucket')
      .locator('[data-diff="removed"]'),
  ).toBeVisible()

  const delta = page.getByTestId('findings-delta')
  await expect(delta).toContainText('+1 new')
  await expect(delta).toContainText('−1 fixed')
  await expect(delta).toContainText('Bucket should be encrypted')
  await expect(delta).toContainText('Network ACL is open')

  // Restore v1: a proposal, never a head write.
  await page.getByLabel('To version').click()
  await page.getByRole('option', { name: 'v1', exact: true }).click()
  await page.getByRole('button', { name: /Restore v1/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Restore v1 as a proposal')
  await dialog.getByRole('button', { name: 'Restore as proposal' }).click()
  await expect(page).toHaveURL(/[?&]proposal=prp_/)
  await expect(page.getByTestId('review-bar')).toContainText('Restore v1')
  await expect(page.getByTestId('ghost-canvas')).toBeVisible()

  // The proposal did not write a version: the head is still v3 and the history is still three.
  await page.getByRole('link', { name: 'Versions' }).click()
  const history = page.getByTestId('version-timeline')
  await expect(history.locator('li')).toHaveCount(3)
  await expect(history.getByRole('button', { name: /v3/ })).toContainText('head')
})

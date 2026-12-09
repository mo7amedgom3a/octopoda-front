/**
 * One change, reflected everywhere: adding services (through the warehouse API, as another person
 * or an accepted agent proposal would) updates the live Terraform tree in Monaco, the live cost,
 * the quick security checks and the `.octo` page's Terraform tab, without a reload. A proposal
 * shows as a per-file diff against the head.
 */
import { type APIRequestContext, expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

type Seeded = Awaited<ReturnType<typeof seedArchitecture>>

async function revision(request: APIRequestContext, s: Seeded): Promise<number> {
  const graph = await (
    await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })
  ).json()
  return graph.revision as number
}

async function apply(request: APIRequestContext, s: Seeded, ops: unknown[]) {
  const response = await request.post(`/v1/architectures/${s.arcId}/change-sets`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: { baseRevision: await revision(request, s), source: { component: 'canvas' }, ops },
  })
  expect(response.ok(), await response.text()).toBe(true)
}

const add = (tempId: string, handle: string, kind: string, overrides?: object) => ({
  op: 'component.add',
  component: { tempId, handle, name: handle, kind, ...(overrides ? { overrides } : {}) },
})

test('a change shows up in Terraform, cost and security at once', async ({ browser, request }) => {
  test.setTimeout(120_000)
  const seeded = await seedArchitecture(request, 'live')
  // A priced region (the default one has no price list yet), so the live cost is a number.
  const created = await request.post(`/v1/projects/${seeded.projectId}/architectures`, {
    headers: seeded.headers,
    data: { name: 'live', region: 'us-east-1' },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const s: Seeded = { ...seeded, arcId: ((await created.json()) as { id: string }).id }

  await apply(request, s, [add('f', 'orders-fn', 'aws_lambda_function')])

  const page = await (
    await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)

  // 1 · Terraform is live: root + modules; a new service lands in its domain module, flagged.
  await page.goto(`/architectures/${s.arcId}/terraform`)
  await expect(page.getByTestId('terraform-source-hint')).toContainText('Live')
  const tree = page.getByTestId('terraform-file-tree')
  await expect(tree.locator('[data-path="modules/compute/main.tf"]')).toBeVisible({
    timeout: 20_000,
  })
  await expect(tree.locator('[data-path="modules/data/main.tf"]')).toHaveCount(0)

  await apply(request, s, [add('b', 'orders-bucket', 'aws_s3_bucket')])
  await expect(tree.locator('[data-path="modules/data/main.tf"]')).toHaveAttribute(
    'data-status',
    'added',
    { timeout: 20_000 },
  )
  await expect(page.getByTestId('terraform-live-change')).toContainText('modules/data/main.tf')
  await tree.locator('[data-path="modules/data/main.tf"] button').click()
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as {
            __monaco?: { editor: { getModels: () => { getValue: () => string }[] } }
          }
        ).__monaco?.editor
          .getModels()
          .some((model) => model.getValue().includes('resource "aws_s3_bucket" "orders-bucket"')),
      ),
    )
    .toBe(true)

  // 2 · Cost: the live estimate re-prices when a database is added.
  await page.getByRole('link', { name: 'Cost' }).first().click()
  const live = page.getByTestId('live-cost')
  await expect(live).toHaveAttribute('data-total-cents', /\d+/, { timeout: 20_000 })
  const before = Number(await live.getAttribute('data-total-cents'))
  await apply(request, s, [
    add('d', 'orders-db', 'aws_db_instance', {
      engine: 'postgres',
      instance_class: 'db.t4g.micro',
      allocated_storage: 20,
    }),
  ])
  await expect
    .poll(async () => Number(await live.getAttribute('data-total-cents')), { timeout: 20_000 })
    .toBeGreaterThan(before)

  // 3 · Security: quick checks already know about the bucket and the new database.
  await page.goto(`/architectures/${s.arcId}/evidence`)
  const checks = page.getByTestId('quick-checks')
  await expect(checks.locator('[data-rule="CKV2_AWS_6"]')).toBeVisible({ timeout: 20_000 })
  await expect(checks.locator('[data-rule="CKV_AWS_16"]')).toBeVisible()
  // Making the database private and encrypted clears those rules live.
  const graph = await (
    await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })
  ).json()
  const db = Object.values(graph.components as Record<string, { id: string; handle: string }>).find(
    (component) => component.handle === 'orders-db',
  )!
  await apply(request, s, [
    { op: 'component.update', targetId: db.id, path: '/overrides/storage_encrypted', value: true },
  ])
  await expect(checks.locator('[data-rule="CKV_AWS_16"]')).toHaveCount(0, { timeout: 20_000 })

  // 4 · A proposal is a per-file diff against the head.
  const proposal = await request.post(`/v1/architectures/${s.arcId}/proposals`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: {
      baseRevision: await revision(request, s),
      source: { component: 'agent' },
      title: 'Add an orders queue',
      rationale: 'Orders need a buffer.',
      ops: [add('q', 'orders-queue', 'aws_sqs_queue')],
    },
  })
  expect(proposal.ok(), await proposal.text()).toBe(true)
  const proposalId = ((await proposal.json()) as { proposal: { id: string } }).proposal.id
  await page.goto(`/architectures/${s.arcId}/terraform?proposal=${proposalId}`)
  await expect(page.getByTestId('terraform-proposal-summary')).toContainText('change against', {
    timeout: 20_000,
  })
  await expect(tree.locator('[data-path="modules/messaging/main.tf"]')).toHaveAttribute(
    'data-status',
    'added',
  )
  await expect(page.locator('.monaco-diff-editor').first()).toBeVisible({ timeout: 20_000 })

  // 5 · The `.octo` page shows the same live Terraform beside the code.
  await page.goto(`/architectures/${s.arcId}/code`)
  await page.getByTestId('code-pane-terraform').click()
  await expect(
    page.getByTestId('terraform-file-tree').locator('[data-path="modules/data/main.tf"]'),
  ).toBeVisible({ timeout: 20_000 })
})

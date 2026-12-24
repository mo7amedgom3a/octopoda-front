import { type APIRequestContext, expect, test } from '@playwright/test'

import { graphOf, joinAsViewer, openStudio, seedArchitecture } from './helpers'

type Seeded = Awaited<ReturnType<typeof seedArchitecture>>

async function head(request: APIRequestContext, s: Seeded) {
  const g = await (
    await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })
  ).json()
  return g as {
    revision: number
    components: Record<string, { id: string; handle: string }> | { id: string; handle: string }[]
  }
}

async function idsByHandle(request: APIRequestContext, s: Seeded) {
  const g = await head(request, s)
  const list = Array.isArray(g.components) ? g.components : Object.values(g.components)
  return { revision: g.revision, ids: Object.fromEntries(list.map((c) => [c.handle, c.id])) }
}

/** What an agent or MCP client does: propose, don't commit. */
async function propose(
  request: APIRequestContext,
  s: Seeded,
  title: string,
  ops: unknown[],
  baseRevision?: number,
) {
  const base = baseRevision ?? (await idsByHandle(request, s)).revision
  const res = await request.post(`/v1/architectures/${s.arcId}/proposals`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: {
      baseRevision: base,
      source: { component: 'agent' },
      title,
      rationale: 'Orders need a buffer.',
      ops,
    },
  })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).proposal as { id: string }
}

test('FE-06: inbox, ghost diff, accept, reject, viewers, stale base', async ({
  browser,
  request,
}) => {
  test.setTimeout(60_000)
  const s = await seedArchitecture(request, 'fe06')
  const added = await request.post(`/v1/architectures/${s.arcId}/ui/actions`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: {
      baseRevision: 0,
      actions: [
        { type: 'add', kind: 'aws_lambda_function', ref: 'f', name: 'orders', handle: 'orders' },
        { type: 'add', kind: 'aws_s3_bucket', ref: 'b', name: 'old-bucket', handle: 'old-bucket' },
      ],
    },
  })
  expect(added.ok()).toBe(true)
  const { ids } = await idsByHandle(request, s)

  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)
  await expect(page.getByTestId('node-orders')).toBeVisible()

  // 1 · An agent proposal arrives live: a toast and the panel count, no reload.
  const p1 = await propose(request, s, 'Add an orders queue', [
    {
      op: 'component.add',
      component: {
        tempId: 't1',
        handle: 'orders-queue',
        name: 'orders-queue',
        kind: 'aws_sqs_queue',
      },
    },
    { op: 'component.update', targetId: ids.orders, path: '/overrides/timeout', value: 45 },
    { op: 'edge.add', edge: { tempId: 'e1', fromId: 't1', toId: ids.orders, intent: 'triggers' } },
    { op: 'component.remove', targetId: ids['old-bucket'] },
  ])
  await expect(page.getByText('New proposal to review')).toBeVisible()
  await expect(page.getByRole('tab', { name: /Proposals\s*1/ })).toBeVisible()

  // 2 · Review: the ghost overlay on the canvas, the change list and impact in the panel.
  await page.getByRole('button', { name: 'Review' }).click()
  await expect(page).toHaveURL(new RegExp(`proposal=${p1.id}`))
  const ghost = page.getByTestId('ghost-canvas')
  await expect(ghost.getByTestId('node-orders-queue').locator('[data-diff="added"]')).toBeVisible()
  await expect(ghost.getByTestId('node-orders').locator('[data-diff="changed"]')).toBeVisible()
  await expect(ghost.getByTestId('node-old-bucket').locator('[data-diff="removed"]')).toBeVisible()
  const detail = page.getByTestId('proposal-detail')
  await expect(detail.getByRole('heading', { name: 'Add an orders queue' })).toBeVisible()
  await expect(detail.getByText('Agent', { exact: true })).toBeVisible()
  await expect(detail.getByLabel('1 added, 1 changed, 1 removed')).toBeVisible()
  await expect(detail.getByText('timeout')).toBeVisible()
  await expect(detail.getByText('orders-queue → orders')).toBeVisible()
  // The committed graph is untouched while reviewing.
  expect(
    Object.values((await graphOf(page)).components)
      .map((c) => c.name)
      .sort(),
  ).toEqual(['old-bucket', 'orders'])

  // 3 · Viewers see the same diff, without the buttons.
  const viewer = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(viewer, await joinAsViewer(request, s), `${s.arcId}?proposal=${p1.id}`)
  const vd = viewer.getByTestId('proposal-detail')
  await expect(vd.getByRole('heading', { name: 'Add an orders queue' })).toBeVisible()
  await expect(viewer.getByTestId('ghost-canvas').locator('[data-diff="added"]')).toBeVisible()
  await expect(vd.getByRole('button', { name: /Accept/ })).toHaveCount(0)
  await expect(vd.getByRole('button', { name: /Reject/ })).toHaveCount(0)
  await expect(vd).toContainText('needs the engineer role')

  // 4 · Accept: one change set applied, a version toast, the review closes, the canvas has it.
  await detail.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByText('Accepted “Add an orders queue”')).toBeVisible()
  await expect(page.getByText(/now at revision \d+/)).toBeVisible()
  await expect(page.getByTestId('review-bar')).toHaveCount(0)
  await expect(page.getByTestId('node-orders-queue')).toBeVisible()
  await expect(page.getByTestId('node-old-bucket')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Proposals', exact: true })).toBeVisible()

  // 5 · Reject with a reason.
  const p2 = await propose(request, s, 'Add a cache bucket', [
    { op: 'component.add', component: { tempId: 'c', handle: 'cache', kind: 'aws_s3_bucket' } },
  ])
  await page.goto(`/architectures/${s.arcId}?proposal=${p2.id}`)
  await detail.getByRole('button', { name: 'Reject' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Reject proposal' })).toBeDisabled()
  await dialog.getByLabel('Reason').fill('We cache in Redis.')
  await dialog.getByRole('button', { name: 'Reject proposal' }).click()
  await expect(page.getByText('Rejected “Add a cache bucket”')).toBeVisible()
  await page.getByRole('link', { name: 'Proposals', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Proposals', level: 1 })).toBeVisible()
  const inbox = page.getByRole('list', { name: 'Proposals' }).first()
  await page.getByRole('tab', { name: /Rejected/ }).click()
  await expect(inbox.getByRole('button', { name: /Add a cache bucket/ })).toBeVisible()
  await page.getByRole('tab', { name: /Accepted/ }).click()
  await expect(inbox.getByRole('button', { name: /Add an orders queue/ })).toBeVisible()

  // 6 · Stale base: the graph changed the same field after it was proposed → explained, Accept disabled.
  const { revision } = await idsByHandle(request, s)
  const p3 = await propose(request, s, 'Rename orders', [
    { op: 'component.update', targetId: ids.orders, path: '/name', value: 'orders-api' },
  ])
  // A conflicting edit (the same field): an unrelated one is rebased onto the head instead.
  const moved = await request.post(`/v1/architectures/${s.arcId}/change-sets`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: {
      baseRevision: revision,
      source: { component: 'canvas' },
      ops: [{ op: 'component.update', targetId: ids.orders, path: '/name', value: 'orders-svc' }],
    },
  })
  expect(moved.ok()).toBe(true)
  await page.goto(`/architectures/${s.arcId}?proposal=${p3.id}`)
  await expect(detail.getByText(/changed since this was proposed/)).toBeVisible()
  await expect(detail.getByRole('button', { name: 'Accept proposal' })).toBeDisabled()
})

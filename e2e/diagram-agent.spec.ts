import { type APIRequestContext, expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

/** A small network graph: a VPC with two subnets, a function, a bucket and a role. */
const OPS = [
  {
    op: 'component.add',
    component: {
      tempId: 'vpc',
      handle: 'main',
      kind: 'aws_vpc',
      overrides: { cidr_block: '10.0.0.0/16' },
    },
  },
  {
    op: 'component.add',
    component: {
      tempId: 'pub',
      handle: 'public-a',
      kind: 'aws_subnet',
      parentId: 'vpc',
      overrides: { cidr_block: '10.0.1.0/24', availability_zone: 'us-east-1a' },
    },
  },
  {
    op: 'component.add',
    component: {
      tempId: 'priv',
      handle: 'private-a',
      kind: 'aws_subnet',
      parentId: 'vpc',
      overrides: { cidr_block: '10.0.2.0/24', availability_zone: 'us-east-1a' },
    },
  },
  {
    op: 'component.add',
    component: { tempId: 'fn', handle: 'api', kind: 'aws_lambda_function', parentId: 'priv' },
  },
  { op: 'component.add', component: { tempId: 'bucket', handle: 'assets', kind: 'aws_s3_bucket' } },
  { op: 'component.add', component: { tempId: 'role', handle: 'api-role', kind: 'aws_iam_role' } },
  { op: 'edge.add', edge: { tempId: 'e1', fromId: 'fn', toId: 'bucket', intent: 'writes_to' } },
]

async function seedGraph(
  request: APIRequestContext,
  arcId: string,
  headers: Record<string, string>,
) {
  const res = await request.post(`/v1/architectures/${arcId}/change-sets`, {
    data: { baseRevision: 0, source: { component: 'dsl' }, ops: OPS },
    headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
  })
  expect(res.ok(), await res.text()).toBe(true)
}

async function layoutRevision(
  request: APIRequestContext,
  arcId: string,
  headers: Record<string, string>,
) {
  const res = await request.get(`/v1/architectures/${arcId}/layout`, { headers })
  return ((await res.json()) as { revision: number }).revision
}

test('diagram: organize → preview → apply → revert', async ({ browser, request }) => {
  const { session, arcId, headers } = await seedArchitecture(request, 'dgm')
  await seedGraph(request, arcId, headers)
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)
  await expect(page.locator('.react-flow__node').first()).toBeVisible()

  // 1 · Organize for a 16:9 slide: a draft, previewed; nothing is stored yet.
  await page.getByRole('button', { name: 'Organize the layout' }).click()
  await page.getByRole('menuitemradio', { name: 'Slide 16:9' }).click()
  await page.getByRole('menuitem', { name: /^Organize Zones/ }).click()
  const banner = page.getByTestId('layout-draft-banner')
  await expect(banner).toContainText('Slide 16:9')
  await expect(banner).toContainText('0 overlaps')
  await expect(page.getByTestId('layout-board')).toBeVisible()
  await expect(page.locator('[data-testid^="zone-"]').first()).toBeVisible()
  await expect(page.getByText('Previewing a layout draft')).toBeVisible()
  // The preview fit keeps the board clear of the banner on top of the canvas.
  await expect
    .poll(async () => {
      const [b, board] = await Promise.all([
        banner.boundingBox(),
        page.getByTestId('layout-board').boundingBox(),
      ])
      return b && board ? board.y - (b.y + b.height) : -1
    })
    .toBeGreaterThanOrEqual(0)
  expect(await layoutRevision(request, arcId, headers)).toBe(0)

  // 2 · Apply: one layout write; the zones and board stay on the canvas.
  await page.getByTestId('apply-layout-draft').click()
  await expect(banner).toBeHidden()
  await expect(page.getByText('Layout applied')).toBeVisible()
  await expect(page.getByTestId('layout-board')).toBeVisible()
  await expect.poll(() => layoutRevision(request, arcId, headers)).toBe(1)

  // 3 · Revert from the toast: the previous (empty) layout is back, without zones or board.
  await page.getByRole('button', { name: 'Revert' }).click()
  await expect(page.getByText('Layout reverted')).toBeVisible()
  await expect.poll(() => layoutRevision(request, arcId, headers)).toBe(2)
  await expect(page.getByTestId('layout-board')).toBeHidden()
})

test('diagram: discard leaves the canvas as it was', async ({ browser, request }) => {
  const { session, arcId, headers } = await seedArchitecture(request, 'dgm-discard')
  await seedGraph(request, arcId, headers)
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)
  await expect(page.locator('.react-flow__node').first()).toBeVisible()

  await page.getByRole('button', { name: 'Organize the layout' }).click()
  await page.getByRole('menuitem', { name: /^Organize Zones/ }).click()
  await expect(page.getByTestId('layout-draft-banner')).toContainText('Fit to content')
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByTestId('layout-draft-banner')).toBeHidden()
  await expect(page.getByTestId('layout-board')).toBeHidden()
  expect(await layoutRevision(request, arcId, headers)).toBe(0)
})

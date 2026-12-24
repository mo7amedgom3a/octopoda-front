import { expect, type Page, test } from '@playwright/test'

import { graphOf, joinAsViewer, openStudio, seedArchitecture } from './helpers'

/** Real ids of committed components of `kind`. */
async function idsOf(page: Page, kind: string): Promise<string[]> {
  const g = await graphOf(page)
  return Object.entries(g.components as Record<string, { kind?: string }>)
    .filter(([, c]) => c.kind === kind)
    .map(([id]) => id)
}

async function nodeBox(page: Page, id: string) {
  const box = await page.locator(`.react-flow__node[data-id="${id}"]`).boundingBox()
  if (!box) throw new Error(`node ${id} is not on screen`)
  return box
}

/** Drag a kind from the palette and drop it at a screen point. */
async function dropKind(page: Page, kind: string, at: { x: number; y: number }) {
  const canvas = page.getByTestId('canvas')
  const box = (await canvas.boundingBox())!
  await page
    .locator(`[data-kind="${kind}"]`)
    .dragTo(canvas, { targetPosition: { x: at.x - box.x, y: at.y - box.y } })
}

async function addAndWait(page: Page, kind: string, at: { x: number; y: number }) {
  const before = (await idsOf(page, kind)).length
  await dropKind(page, kind, at)
  await expect.poll(async () => (await idsOf(page, kind)).length).toBe(before + 1)
  const id = (await idsOf(page, kind)).at(-1)!
  // Drawn from the server's view (real id), not only the optimistic ghost.
  await expect(page.locator(`.react-flow__node[data-id="${id}"]`)).toBeVisible()
  return id
}

test('W3: design on the canvas', async ({ browser, request }) => {
  const seeded = await seedArchitecture(request, 'w3')
  const { session, arcId } = seeded
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)
  await expect(page.getByText('Start your architecture')).toBeVisible()

  const canvas = (await page.getByTestId('canvas').boundingBox())!
  const center = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 }

  // 1 · VPC → subnet inside it → Lambda inside the subnet → SQS at the top level.
  const vpc = await addAndWait(page, 'aws_vpc', center)
  const vpcBox = await nodeBox(page, vpc)
  const subnet = await addAndWait(page, 'aws_subnet', {
    x: vpcBox.x + vpcBox.width / 2,
    y: vpcBox.y + vpcBox.height / 2 + 10,
  })
  const subnetBox = await nodeBox(page, subnet)
  const lambda = await addAndWait(page, 'aws_lambda_function', {
    x: subnetBox.x + subnetBox.width / 2,
    y: subnetBox.y + subnetBox.height / 2 + 10,
  })
  const vpcNow = await nodeBox(page, vpc)
  const queue = await addAndWait(page, 'aws_sqs_queue', { x: vpcNow.x - 260, y: vpcNow.y + 60 })

  const g = await graphOf(page)
  const parent = (id: string) =>
    (g.components[id] as unknown as { parentId: string | null }).parentId
  expect(parent(subnet)).toBe(vpc)
  expect(parent(lambda)).toBe(subnet)
  expect(parent(queue)).toBeNull()

  // 2 · Connect the queue to the Lambda; the only allowed intent is `triggers`.
  const q = page.locator(`.react-flow__node[data-id="${queue}"]`)
  const fn = page.locator(`.react-flow__node[data-id="${lambda}"]`)
  await q.hover()
  const from = (await q.locator('.react-flow__handle[data-handleid="right"]').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await fn.hover()
  const to = (await fn.locator('.react-flow__handle[data-handleid="left"]').boundingBox())!
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
  await page.mouse.up()
  const picker = page.getByRole('dialog', { name: 'Choose how they connect' })
  if (await picker.isVisible().catch(() => false))
    await picker.getByRole('button', { name: 'triggers' }).click()
  await expect
    .poll(
      async () =>
        Object.values(
          (await graphOf(page)) as unknown as {
            connections: Record<string, { fromId: string; toId: string; intent: string }>
          },
        ).length,
    )
    .toBeGreaterThan(0)
  await expect
    .poll(async () => {
      const graph = (await graphOf(page)) as unknown as {
        connections: Record<string, { fromId: string; toId: string; intent: string }>
      }
      return Object.values(graph.connections).map((e) => `${e.fromId}>${e.toId}:${e.intent}`)
    })
    .toContain(`${queue}>${lambda}:triggers`)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  // 3 · An invalid drop (Lambda onto an S3 bucket) is refused with a hint; nothing is written.
  const bucket = await addAndWait(page, 'aws_s3_bucket', { x: vpcNow.x - 260, y: vpcNow.y + 220 })
  const lambdas = (await idsOf(page, 'aws_lambda_function')).length
  const revBefore = (await graphOf(page)).revision
  const bucketBox = await nodeBox(page, bucket)
  await dropKind(page, 'aws_lambda_function', {
    x: bucketBox.x + bucketBox.width / 2,
    y: bucketBox.y + bucketBox.height / 2,
  })
  await expect(page.getByText("can't hold other components").first()).toBeVisible()
  expect((await idsOf(page, 'aws_lambda_function')).length).toBe(lambdas)
  expect((await graphOf(page)).revision).toBe(revBefore)

  // 4 · Moving a node is layout only: the graph revision stays, the position persists.
  const qBox = await nodeBox(page, queue)
  await page.mouse.move(qBox.x + 40, qBox.y + qBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(qBox.x + 40, qBox.y + qBox.height / 2 - 120, { steps: 10 })
  await page.mouse.up()
  const headers = { Authorization: `Bearer ${session.accessToken}` }
  await expect
    .poll(async () => {
      const view = await (await request.get(`/v1/architectures/${arcId}/view`, { headers })).json()
      return view.components.find((c: { id: string }) => c.id === queue)?.ui.pinned
    })
    .toBe(true)
  expect((await graphOf(page)).revision).toBe(revBefore)

  // 4b · Tidy up: ELK lays out the whole hierarchy and saves it as one layout; still no revision bump.
  await page.getByRole('button', { name: 'Organize the layout' }).click()
  await page.getByRole('menuitem', { name: /^Tidy up/ }).click()
  await expect(page.getByText('Layout tidied')).toBeVisible()
  await expect
    .poll(async () => {
      const view = await (await request.get(`/v1/architectures/${arcId}/view`, { headers })).json()
      return view.components.every((c: { ui: { pinned: boolean } }) => c.ui.pinned)
    })
    .toBe(true)
  expect((await graphOf(page)).revision).toBe(revBefore)
  await page.waitForTimeout(500)

  // 4c · A nested node can't be dragged out of its container: the Lambda stays in its subnet.
  const fnBox = await nodeBox(page, lambda)
  await page.mouse.move(fnBox.x + 30, fnBox.y + fnBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(canvas.x + 20, canvas.y + 20, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(800)
  expect(parent(lambda)).toBe(subnet)
  const inside = async () => {
    const s = await nodeBox(page, subnet)
    const f = await nodeBox(page, lambda)
    return (
      f.x >= s.x - 1 &&
      f.y >= s.y - 1 &&
      f.x + f.width <= s.x + s.width + 1 &&
      f.y + f.height <= s.y + s.height + 1
    )
  }
  expect(await inside()).toBe(true)

  // 4d · Dropping a node on another one doesn't stack them: it lands on the nearest free spot.
  const second = await addAndWait(page, 'aws_sqs_queue', { x: vpcNow.x - 260, y: vpcNow.y + 400 })
  const [a, b] = [await nodeBox(page, queue), await nodeBox(page, second)]
  await page.mouse.move(b.x + 30, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + 40, a.y + a.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect
    .poll(async () => {
      const [x, y] = [await nodeBox(page, queue), await nodeBox(page, second)]
      return !(
        x.x + x.width <= y.x ||
        y.x + y.width <= x.x ||
        x.y + x.height <= y.y ||
        y.y + y.height <= x.y
      )
    })
    .toBe(false)

  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } })
  await page.screenshot({ path: test.info().outputPath('w3-canvas.png') })

  // 5 · Viewers get a read-only canvas.
  const viewer = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(viewer, await joinAsViewer(request, seeded), arcId)
  await expect(viewer.getByText('View only')).toBeVisible()
  await expect(viewer.getByRole('complementary', { name: 'Components' })).toHaveCount(0)
  await expect(viewer.locator(`.react-flow__node[data-id="${queue}"]`)).not.toHaveClass(/draggable/)
})

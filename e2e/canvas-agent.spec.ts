import { expect, type Page, test } from '@playwright/test'

import { call, invariants, joinAsViewer, openStudio, seedArchitecture } from './helpers'

test.use({ actionTimeout: 10_000, viewport: { width: 1600, height: 1000 } })
type Seeded = Awaited<ReturnType<typeof seedArchitecture>>
type Request = Parameters<typeof call>[0]

const add = (tempId: string, handle: string, kind: string, more: Record<string, unknown> = {}) => ({
  op: 'component.add',
  component: { tempId, handle, kind, ...more },
})
const subnet = (id: string, handle: string, zone: string, cidr: string) =>
  add(id, handle, 'aws_subnet', {
    parentId: 'vpc',
    overrides: { cidr_block: cidr, availability_zone: zone },
  })

/** A VPC over two zones with a function in each, a bucket and a queue. */
const OPS = [
  add('vpc', 'main', 'aws_vpc', { overrides: { cidr_block: '10.0.0.0/16' } }),
  subnet('a', 'private-a', 'us-east-1a', '10.0.1.0/24'),
  subnet('b', 'private-b', 'us-east-1b', '10.0.2.0/24'),
  add('api', 'orders-api', 'aws_lambda_function', { parentId: 'a' }),
  add('worker', 'orders-worker', 'aws_lambda_function', { parentId: 'b' }),
  add('queue', 'orders-queue', 'aws_sqs_queue'),
  add('bucket', 'assets', 'aws_s3_bucket'),
  ...[
    ['api', 'queue', 'publishes_to'],
    ['worker', 'bucket', 'writes_to'],
  ].map(([fromId, toId, intent], n) => ({
    op: 'edge.add',
    edge: { tempId: `e${n}`, fromId, toId, intent },
  })),
]

async function seed(request: Request, slug: string): Promise<Seeded> {
  const s = await seedArchitecture(request, slug)
  const res = await request.post(`/v1/architectures/${s.arcId}/change-sets`, {
    data: { baseRevision: 0, source: { component: 'dsl' }, ops: OPS },
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
  })
  expect(res.ok(), await res.text()).toBe(true)
  return s
}

const message = (page: Page) => page.getByLabel('Message the agent')
const card = (page: Page, name: string) =>
  page.locator('.react-flow__node').filter({ hasText: name }).last()

test('canvas agent: mention components, icons and the selection', async ({ page, request }) => {
  const s = await seed(request, 'cag-mention')
  await openStudio(page, s.session, s.arcId)

  // 1 · Right-click a component: the chat opens with it in the message.
  await card(page, 'orders-api').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Mention in chat' }).click()
  await expect(message(page)).toHaveValue('@orders-api ')
  await expect(message(page)).toBeFocused()

  // 2 · Type @ and pick with the keyboard: an icon of the library, then a page.
  await page.keyboard.type('and @users')
  await expect(page.getByTestId('mention-list').getByRole('group', { name: 'Icons' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(message(page)).toHaveValue(/^@orders-api and @users\S* $/)
  await page.keyboard.type('on @netw')
  await page.getByRole('option', { name: /Network topology/ }).click()

  // 3 · What is selected goes along, unless it is left out.
  await card(page, 'orders-queue').click()
  await page.getByRole('tab', { name: 'Agent' }).click()
  const selection = page.getByTestId('mention-selection')
  await expect(selection).toContainText('orders-queue')
  await selection.getByRole('button', { name: 'Leave orders-queue out' }).click()
  await expect(selection).toBeHidden()
  await page.getByRole('button', { name: 'Send message' }).click()

  // 4 · The sent message keeps them, and they lead back to the canvas.
  const sent = page.getByTestId('message-mentions')
  await expect(sent).toContainText('orders-api')
  await expect(sent).toContainText('Network topology')
  await expect(sent).not.toContainText('orders-queue')
  await sent.getByRole('button', { name: 'Show Network topology on the canvas' }).click()
  await expect(page).toHaveURL(/page=network/)
})

const revision = async (request: Request, s: Seeded) =>
  (
    (await (
      await request.get(`/v1/architectures/${s.arcId}/layout`, { headers: s.headers })
    ).json()) as { revision: number }
  ).revision

test('canvas agent: compare arrangements, switch, apply one', async ({ page, request }) => {
  const s = await seed(request, 'cag-options')
  await openStudio(page, s.session, s.arcId)
  await expect(card(page, 'orders-api')).toBeVisible()

  // 1 · From the menu, without a model: options side by side, one recommended, nothing saved.
  await page.getByRole('button', { name: 'Organize the layout' }).click()
  await page.getByRole('menuitem', { name: /^Compare options/ }).click()
  const banner = page.getByTestId('layout-draft-banner')
  const choices = banner.getByRole('group', { name: 'Arrangements' }).getByRole('button')
  await expect(choices.first()).toBeVisible()
  expect(await choices.count()).toBeGreaterThan(1)
  await expect(choices.filter({ hasText: 'Recommended' })).toHaveAttribute('aria-pressed', 'true')
  const other = choices.filter({ hasNotText: 'Recommended' }).first()
  const title = (await other.innerText()).trim()
  await other.click()
  await expect(banner.getByText(title).first()).toBeVisible()
  await expect(other).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(banner).toBeHidden()
  expect(await revision(request, s)).toBe(0)

  // 2 · The approach the person names is the one the agent recommends.
  await page.getByRole('tab', { name: 'Agent' }).click()
  await message(page).fill('Arrange the diagram by availability zone')
  await page.getByRole('button', { name: 'Send message' }).click()
  const answer = page.getByTestId('layout-draft-card')
  const row = answer.getByRole('listitem').filter({ hasText: 'By availability zone' })
  await expect(row).toContainText('Recommended', { timeout: 30_000 })
  await row.getByRole('button', { name: /^Preview/ }).click()
  await expect(banner).toContainText('By availability zone')
  await page.getByTestId('apply-layout-draft').click()
  await expect(page.getByText('Layout applied')).toBeVisible()
  await expect.poll(() => revision(request, s)).toBe(1)
})

const drawingOf = async (request: Request, s: Seeded) =>
  (
    (await (
      await request.get(`/v1/architectures/${s.arcId}/view`, { headers: s.headers })
    ).json()) as { drawing: { items: { type: string }[] } | null }
  ).drawing?.items ?? []

async function ask(page: Page, text: string) {
  await page.getByRole('tab', { name: 'Agent' }).click()
  await message(page).fill(text)
  await page.getByRole('button', { name: 'Send message' }).click()
}

test('canvas agent: draw and colour, preview, apply, revert; the architecture stays', async ({
  page,
  request,
}) => {
  const s = await seed(request, 'cag-draw')
  await openStudio(page, s.session, s.arcId)
  await expect(card(page, 'orders-api')).toBeVisible()
  const before = await invariants(request, s)

  // 1 · One sentence: a colour, an icon, a note. Nothing is saved while it is a preview.
  await ask(
    page,
    'make orders-api red, put a users icon in front of orders-api and add a note below orders-queue saying "check retries"',
  )
  const answer = page.getByTestId('canvas-draft-card')
  await expect(answer).toContainText('2 added, 1 component restyled', { timeout: 30_000 })
  await answer.getByRole('button', { name: 'Preview on canvas' }).click()
  const banner = page.getByTestId('canvas-draft-banner')
  await expect(banner).toContainText('2 added, 1 component restyled')
  await expect(page.locator('[data-testid^="drawing-"] [data-diff="added"]')).toHaveCount(2)
  await expect(page.getByTestId('node-orders-api')).toHaveAttribute('data-tone', 'red')
  await expect(page.getByTestId('drawing-icon').locator('img')).toHaveJSProperty('complete', true)
  await expect(page.getByRole('img', { name: /Icon not available/ })).toHaveCount(0)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500) // the colours fade over
    await page.screenshot({ path: test.info().outputPath(`preview-${colorScheme}.png`) })
  }
  expect(await drawingOf(request, s)).toHaveLength(0)
  expect(await revision(request, s)).toBe(0)

  // 2 · Someone colours another component meanwhile: update the preview, then apply.
  const queue = (await page
    .locator('.react-flow__node', { has: page.getByTestId('node-orders-queue') })
    .getAttribute('data-id'))!
  const patched = await request.patch(`/v1/architectures/${s.arcId}/layout/appearance`, {
    data: { components: { [queue]: { tone: 'green', width: 220, height: 76 } } },
    headers: s.headers,
  })
  expect(patched.ok(), await patched.text()).toBe(true)
  await expect(banner.getByRole('alert')).toContainText('The page changed')
  await banner.getByRole('button', { name: 'Update preview' }).click()
  await page.getByTestId('apply-canvas-draft').click()
  await expect(page.getByText('Applied to the canvas')).toBeVisible()
  await expect(banner).toBeHidden()
  await expect(page.getByTestId('node-orders-api')).toHaveAttribute('data-tone', 'red')
  await expect(page.getByTestId('node-orders-queue')).toHaveAttribute('data-tone', 'green')
  expect((await drawingOf(request, s)).map((i) => i.type).sort()).toEqual(['icon', 'shape'])

  // 3 · The chat card takes it back; the other person's colour stays.
  await answer.getByRole('button', { name: 'Revert' }).click()
  await expect(answer).toContainText('Taken back')
  await expect(page.getByTestId('node-orders-api')).not.toHaveAttribute('data-tone', 'red')
  await expect(page.getByTestId('node-orders-queue')).toHaveAttribute('data-tone', 'green')
  expect(await drawingOf(request, s)).toHaveLength(0)

  // 4 · People colour too: right-click, Appearance.
  await card(page, 'orders-api').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Appearance' }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Purple' }).click()
  await expect(page.getByTestId('node-orders-api')).toHaveAttribute('data-tone', 'purple')

  expect(await invariants(request, s)).toEqual(before)
})

test('canvas agent: a mixed message, a new chat, and what a viewer may do', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120_000) // the proposal waits for a real scan in the sandbox
  const s = await seed(request, 'cag-mixed')
  await openStudio(page, s.session, s.arcId)
  await expect(card(page, 'orders-api')).toBeVisible()

  // 1 · Two cards: the drawing to preview, the architecture change as a proposal.
  await ask(page, 'make orders-api blue and add a dead-letter queue')
  await expect(page.getByTestId('canvas-draft-card')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText(/goes to the planner/)).toBeVisible()
  const proposals = await request.get(`/v1/architectures/${s.arcId}/proposals`, {
    headers: s.headers,
  })
  expect(((await proposals.json()) as { data: unknown[] }).data).toHaveLength(1)

  // 2 · A new chat, then back to the first one from the list.
  await page.getByRole('button', { name: 'New chat' }).click()
  await expect(page.getByTestId('canvas-draft-card')).toBeHidden()
  await page.getByRole('button', { name: 'Earlier chats' }).click()
  await page.getByRole('button', { name: /make orders-api blue/ }).click()
  await expect(page.getByTestId('canvas-draft-card')).toBeVisible()

  // 3 · A viewer can look at the preview, not apply it.
  const viewer = await joinAsViewer(request, s)
  const other = await (await browser.newContext()).newPage()
  await openStudio(other, viewer, s.arcId)
  await other.getByRole('tab', { name: 'Agent' }).click()
  await other.getByRole('button', { name: 'Earlier chats' }).click()
  await other.getByRole('button', { name: /make orders-api blue/ }).click()
  await other.getByRole('button', { name: 'Preview on canvas' }).click()
  const banner = other.getByTestId('canvas-draft-banner')
  await expect(banner).toContainText('1 component restyled')
  await expect(banner.getByTestId('apply-canvas-draft')).toHaveCount(0)
  await banner.getByRole('button', { name: 'Close' }).click()
  await card(other, 'orders-api').click({ button: 'right' })
  await expect(other.getByTestId('canvas-menu')).toHaveCount(0)
})

/** Where cards and drawn notes are on the screen, and whether a note covers a card. */
const covers = async (page: Page) => {
  const boxes = async (selector: string) =>
    Promise.all((await page.locator(selector).all()).map(async (l) => (await l.boundingBox())!))
  const notes = await boxes('[data-testid="drawing-shape"]')
  const cards = await boxes('.react-flow__node-resource')
  expect(notes.length).toBeGreaterThan(0)
  return notes.some((n) =>
    cards.some(
      (c) =>
        n.x < c.x + c.width - 1 &&
        c.x < n.x + n.width - 1 &&
        n.y < c.y + c.height - 1 &&
        c.y < n.y + n.height - 1,
    ),
  )
}

test('canvas agent: nothing on top of anything else', async ({ page, request }) => {
  const s = await seed(request, 'cag-space')
  const before = await invariants(request, s)
  const view = (await (
    await request.get(`/v1/architectures/${s.arcId}/view`, { headers: s.headers })
  ).json()) as {
    components: { handle: string; ui: { absolutePosition: { x: number; y: number } } }[]
  }
  const at = view.components.find((c) => c.handle === 'orders-queue')!.ui.absolutePosition
  const note = { type: 'shape', shape: 'note', text: 'Retries', width: 170, height: 100 }
  const put = await request.put(`/v1/architectures/${s.arcId}/drawing`, {
    headers: s.headers,
    data: {
      expectedRevision: 0,
      items: [{ ...note, id: 'pres_retries', x: at.x + 40, y: at.y + 20 }],
      connectors: [],
    },
  })
  expect(put.ok(), await put.text()).toBe(true)
  await openStudio(page, s.session, s.arcId)
  await expect(page.getByTestId('drawing-shape')).toBeVisible()
  await expect.poll(() => covers(page)).toBe(true)

  // 1 · Said in plain words: a preview that moves the note, and only the note.
  await ask(page, 'the note overlaps orders-queue, fix the spacing')
  const answer = page.getByTestId('canvas-draft-card')
  await expect(answer).toContainText('1 changed', { timeout: 30_000 })
  await expect(page.getByTestId('layout-draft-card')).toHaveCount(0)
  await answer.getByRole('button', { name: 'Preview on canvas' }).click()
  await page.getByTestId('apply-canvas-draft').click()
  await expect(page.getByText('Applied to the canvas')).toBeVisible()
  await expect.poll(() => covers(page)).toBe(false)

  // 2 · Asked again, there is nothing left to do.
  await ask(page, 'the note overlaps orders-queue')
  await expect(page.getByText(/already keeps clear/)).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: test.info().outputPath('clear.png') })
  expect(await invariants(request, s)).toEqual(before)
})

test('canvas agent: an arrangement that lands on a drawing offers to move it', async ({
  page,
  request,
}) => {
  const s = await seed(request, 'cag-after')
  const base = `/v1/architectures/${s.arcId}`
  const post = async (path: string, data?: object) => {
    const res = await request.post(base + path, { headers: s.headers, data })
    expect(res.ok(), await res.text()).toBe(true)
    return (await res.json()) as { id: string }
  }
  const queueAt = async () => {
    const view = (await (await request.get(`${base}/view`, { headers: s.headers })).json()) as {
      components: { handle: string; ui: { absolutePosition: { x: number; y: number } } }[]
    }
    return view.components.find((c) => c.handle === 'orders-queue')!.ui.absolutePosition
  }
  // Learn where the arrangement puts the queue, take it back, and draw a note right there.
  const now = await queueAt()
  const trial = await post('/layout-drafts', {})
  await post(`/layout-drafts/${trial.id}/apply`)
  const then = await queueAt()
  await post(`/layout-drafts/${trial.id}/revert`)
  expect(then).not.toEqual(now)
  const note = { type: 'shape', shape: 'note', text: 'Retries', width: 170, height: 100 }
  const put = await request.put(`${base}/drawing`, {
    headers: s.headers,
    data: {
      expectedRevision: 0,
      items: [{ ...note, id: 'pres_retries', x: then.x + 20, y: then.y + 10 }],
      connectors: [],
    },
  })
  expect(put.ok(), await put.text()).toBe(true)

  await openStudio(page, s.session, s.arcId)
  await expect(page.getByTestId('drawing-shape')).toBeVisible()
  await page.getByRole('button', { name: 'Organize the layout' }).click()
  await page.getByRole('menuitem', { name: /^Organize Zones/ }).click()
  await page.getByTestId('apply-layout-draft').click()
  await expect(page.getByText('Some drawings were in the way')).toBeVisible()
  await expect(page.getByTestId('canvas-draft-banner')).toContainText('1 changed')
  await page.getByTestId('apply-canvas-draft').click()
  await expect(page.getByText('Applied to the canvas')).toBeVisible()
  await expect.poll(() => covers(page)).toBe(false)
})

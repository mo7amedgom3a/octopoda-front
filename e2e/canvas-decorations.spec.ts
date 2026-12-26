import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  call,
  importPlan,
  invariants,
  joinAsViewer,
  joinOrg,
  openStudio,
  seedArchitecture,
} from './helpers'

const PLAN = fileURLToPath(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)
// The test browser says it is Windows, so the studio's ⌘ shortcuts are Ctrl here.
test.use({ actionTimeout: 10_000 })
type Seeded = Awaited<ReturnType<typeof seedArchitecture>>
interface Saved {
  revision: number
  items: {
    id: string
    type: string
    x: number
    y: number
    width: number
    text?: string
    icon?: string
    anchor?: { component: string } | null
  }[]
  connectors: {
    id: string
    source: { item?: string; component?: string }
    target: { item?: string; component?: string }
    label?: string
    waypoints?: unknown[]
  }[]
}

const icon = (page: Page) => page.getByTestId('drawing-icon')
const text = (page: Page) => page.getByTestId('drawing-text')
const shape = (page: Page) => page.getByTestId('drawing-shape')
const lines = (page: Page) => page.getByTestId('drawing-line')
const toolbar = (page: Page) => page.getByTestId('drawing-toolbar')

const saved = async (request: Parameters<typeof call>[0], s: Seeded): Promise<Saved> =>
  (await call<{ drawing: Saved | null }>(request, s, 'GET', `/v1/architectures/${s.arcId}/view`))
    .drawing ?? { revision: 0, items: [], connectors: [] }

async function center(at: Locator) {
  const b = (await at.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 })
  await page.mouse.move(to.x, to.y, { steps: 6 })
  await page.mouse.up()
}
/** A spot on the line itself (the middle of its box may be off a line with corners). */
const onLine = (line: Locator) =>
  line
    .locator('path')
    .nth(1)
    .evaluate((el) => {
      const path = el as SVGPathElement
      const p = path.getPointAtLength(path.getTotalLength() * 0.4)
      const at = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()!)
      return { x: at.x, y: at.y }
    })
const clearSelection = (page: Page) => page.keyboard.press('Escape')

test('canvas drawing: icons, text and lines that never touch the architecture', async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000)
  const seeded = await seedArchitecture(request, 'draw')
  await importPlan(request, seeded, readFileSync(PLAN))
  const page = await (
    await browser.newContext({ viewport: { width: 1700, height: 1000 }, acceptDownloads: true })
  ).newPage()
  const broken: string[] = []
  page.on('pageerror', (e) => broken.push(e.message))
  await openStudio(page, seeded.session, seeded.arcId)
  await expect(page.locator('.react-flow__node-resource').first()).toBeVisible()
  const before = await invariants(request, seeded)
  const canvas = page.getByTestId('canvas')
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) })

  // An icon from an open pack, dragged from the palette.
  await page.getByRole('tab', { name: 'Decorations' }).click()
  await page.getByRole('textbox', { name: 'Search icons' }).fill('rocket')
  const tile = page.locator('[data-icon^="open/"]').first()
  await expect(tile).toBeVisible()
  await shot('palette')
  await tile.dragTo(canvas, { targetPosition: { x: 60, y: 90 } })
  await expect(icon(page)).toHaveCount(1)
  await expect(icon(page).locator('img')).toHaveJSProperty('complete', true)
  await expect(page.getByRole('img', { name: /Icon not available/ })).toHaveCount(0)
  await expect(toolbar(page)).toBeVisible()

  // Text: typed in place, Enter keeps it.
  await page.getByRole('button', { name: 'Add text' }).dragTo(canvas, {
    targetPosition: { x: 120, y: 260 },
  })
  await page.getByRole('textbox', { name: 'Text' }).fill('Launch week')
  await page.keyboard.press('Enter')
  await expect(text(page)).toHaveText('Launch week')

  // A line from the icon's handle to the text.
  await clearSelection(page)
  await icon(page).hover()
  await drag(
    page,
    await center(icon(page).locator('[data-side="bottom"]')),
    await center(text(page)),
  )
  await expect(lines(page)).toHaveCount(1)
  await expect(page.getByTestId('page-legend')).toContainText('not a connection')
  await expect
    .poll(async () => (await saved(request, seeded)).connectors.map((c) => [c.source, c.target]))
    .toMatchObject([[{ item: expect.any(String) }, { item: expect.any(String) }]])

  // It follows what it joins, and carries a label.
  const path = () => lines(page).locator('path').nth(1).getAttribute('d')
  const was = await path()
  await clearSelection(page)
  const from = await center(text(page))
  await drag(page, from, { x: from.x + 90, y: from.y + 60 })
  await expect.poll(path).not.toBe(was)
  const middle = await onLine(lines(page))
  await page.mouse.dblclick(middle.x, middle.y)
  await page.getByRole('textbox', { name: 'Line label' }).fill('ships')
  await page.keyboard.press('Enter')
  await expect(page.getByText('ships')).toBeVisible()
  await shot('drawn')

  // Undo and redo take the drawing back and forth.
  await page.keyboard.press('Control+z')
  await expect(page.getByText('ships')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(page.getByText('ships')).toBeVisible()

  // Copy, paste, nudge, delete.
  await icon(page).click()
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(icon(page)).toHaveCount(2)
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Delete')
  await expect(icon(page)).toHaveCount(1)
  await expect(page.locator('.react-flow__node-resource').first()).toBeVisible()

  // A shape can go behind the architecture.
  await page.getByRole('button', { name: 'Add rounded' }).click()
  await expect(shape(page)).toHaveCount(1)
  const layer = () =>
    page
      .locator('.react-flow__node-drawing', { has: shape(page) })
      .evaluate((el) => Number((el as HTMLElement).style.zIndex))
  expect(await layer()).toBeGreaterThan(2000)
  await page.keyboard.press('[')
  await expect.poll(layer).toBeLessThan(0)

  // The line tool joins two components: still only a drawing.
  const cards = page.locator('.react-flow__node-resource')
  const a = cards.filter({ hasText: /lambda|worker|handler|function/i }).first()
  const b = cards.filter({ hasText: /queue|sqs/i }).first()
  await clearSelection(page)
  await page.getByRole('button', { name: 'Draw a line (L)' }).click()
  await expect(page.getByTestId('draw-line-overlay')).toBeVisible()
  await drag(page, await center(a), await center(b))
  await expect(lines(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Make architecture connection' })).toBeVisible()
  await shot('line-tool')

  // Everything is saved, survives a reload, and changed nothing in the architecture.
  await expect.poll(async () => (await saved(request, seeded)).connectors.length).toBe(2)
  await page.reload()
  await expect(lines(page)).toHaveCount(2)
  await expect(icon(page)).toHaveCount(1)
  await expect(text(page)).toHaveText('Launch week')
  await expect(page.getByText('ships')).toBeVisible()
  expect(await invariants(request, seeded)).toEqual(before)

  // Other pages have their own drawing.
  const tab = (name: string) =>
    page.getByTestId('page-tabs').getByRole('button', { name, exact: true })
  await tab('Network topology').click()
  await expect(page.locator('.react-flow__node-resource').first()).toBeVisible()
  await expect(lines(page)).toHaveCount(0)
  await tab('Main diagram').click()
  await expect(lines(page)).toHaveCount(2)

  // Architecture only, and back.
  await page.getByRole('button', { name: 'Show the architecture only' }).click()
  await expect(lines(page)).toHaveCount(0)
  await expect(icon(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the drawing too' }).click()
  await expect(lines(page)).toHaveCount(2)

  // An image of all of it.
  for (const format of ['PNG', 'SVG']) {
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export as an image' }).click()
    await page.getByRole('menuitem', { name: `${format} image` }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`))
    const out = test.info().outputPath(`export.${format.toLowerCase()}`)
    await file.saveAs(out)
    expect(readFileSync(out).length).toBeGreaterThan(20_000)
  }
  expect(broken).toEqual([])
})

test('canvas drawing: a line becomes a connection only when asked', async ({
  browser,
  request,
}) => {
  const seeded = await seedArchitecture(request, 'promote')
  const added = await call<{ idMap: Record<string, string> }>(
    request,
    seeded,
    'POST',
    `/v1/architectures/${seeded.arcId}/ui/actions`,
    {
      baseRevision: 0,
      actions: [
        { type: 'add', kind: 'aws_lambda_function', ref: 'fn', position: { x: 0, y: 0 } },
        { type: 'add', kind: 'aws_sqs_queue', ref: 'q', position: { x: 500, y: 0 } },
      ],
    },
  )
  const page = await (await browser.newContext()).newPage()
  await openStudio(page, seeded.session, seeded.arcId)
  const card = (ref: string) => page.locator(`.react-flow__node[data-id="${added.idMap[ref]}"]`)
  await expect(card('q')).toBeVisible()
  await page.getByRole('button', { name: 'Draw a line (L)' }).click()
  await drag(page, await center(card('fn')), await center(card('q')))
  await expect(lines(page)).toHaveCount(1)
  await expect(page.locator('.react-flow__edge')).toHaveCount(0)

  await page.getByRole('button', { name: 'Make architecture connection' }).click()
  const picker = page.getByRole('dialog', { name: 'Choose how they connect' })
  await picker
    .getByRole('button')
    .first()
    .click({ timeout: 3_000 })
    .catch(() => undefined)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
  await expect(lines(page)).toHaveCount(0)
})

test('canvas drawing: a viewer sees it and cannot change it', async ({ browser, request }) => {
  const seeded = await seedArchitecture(request, 'drawv')
  const drawing = {
    expectedRevision: 0,
    items: [{ id: 'pres_1', type: 'text', x: 0, y: 0, width: 160, height: 32, text: 'Read me' }],
    connectors: [],
  }
  const url = `/v1/architectures/${seeded.arcId}/drawing`
  const put = await request.put(url, { headers: seeded.headers, data: drawing })
  expect(put.status(), await put.text()).toBe(200)
  const viewer = await joinAsViewer(request, seeded)
  const refused = await request.put(url, {
    headers: { Authorization: `Bearer ${viewer.accessToken}` },
    data: { ...drawing, expectedRevision: 1, items: [] },
  })
  expect(refused.status()).toBe(403)
  const page = await (await browser.newContext()).newPage()
  await openStudio(page, viewer, seeded.arcId)
  await expect(text(page)).toHaveText('Read me')
  await text(page).click({ force: true })
  await expect(toolbar(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Draw a line (L)' })).toHaveCount(0)
})

test('canvas drawing: attached icons, groups, sizes and bends', async ({ browser, request }) => {
  const seeded = await seedArchitecture(request, 'shapes')
  const added = await call<{ idMap: Record<string, string> }>(
    request,
    seeded,
    'POST',
    `/v1/architectures/${seeded.arcId}/ui/actions`,
    {
      baseRevision: 0,
      actions: [
        { type: 'add', kind: 'aws_sqs_queue', ref: 'q', position: { x: 0, y: 0, pinned: true } },
      ],
    },
  )
  const box = (id: string, x: number, y: number, more = {}) => ({
    id,
    type: 'shape',
    shape: 'rectangle',
    x,
    y,
    width: 100,
    height: 60,
    ...more,
  })
  const put = await request.put(`/v1/architectures/${seeded.arcId}/drawing`, {
    headers: seeded.headers,
    data: {
      expectedRevision: 0,
      items: [
        box('pres_note', 0, 120),
        box('pres_a', 400, 0, { group: 'g' }),
        box('pres_b', 400, 200, { group: 'g' }),
        box('pres_c', 700, 400),
      ],
      connectors: [
        {
          id: 'pres_l',
          source: { x: 0, y: 0, item: 'pres_b' },
          target: { x: 0, y: 0, item: 'pres_c' },
          routing: 'straight',
        },
      ],
    },
  })
  expect(put.status(), await put.text()).toBe(200)
  const page = await (await browser.newContext()).newPage()
  await openStudio(page, seeded.session, seeded.arcId)
  const node = (id: string) => page.locator(`.react-flow__node[data-id="${id}"]`)
  const item = async (id: string) =>
    (await saved(request, seeded)).items.find((i) => i.id === `pres_${id}`)!
  await expect(node('pres_c')).toBeVisible()

  // Attached: it moves with the component.
  await node('pres_note').click()
  await page.getByRole('button', { name: 'Attach to the component next to it' }).click()
  await expect.poll(async () => (await item('note')).anchor?.component).toBe(added.idMap.q)
  await clearSelection(page)
  const queue = node(added.idMap.q!)
  const gap = async () => {
    const [q, n] = [await center(queue), await center(node('pres_note'))]
    return [Math.round(n.x - q.x), Math.round(n.y - q.y)]
  }
  const was = await gap()
  const from = await center(queue)
  await drag(page, from, { x: from.x - 60, y: from.y - 50 })
  await expect.poll(async () => Math.round((await center(queue)).x)).toBeLessThan(from.x - 30)
  await expect.poll(gap).toEqual(was)

  // A group moves as one, on the first drag of one member.
  const [ax, bx] = [(await item('a')).x, (await item('b')).x]
  const a = await center(node('pres_a'))
  await drag(page, a, { x: a.x + 45, y: a.y + 5 })
  await expect.poll(async () => (await item('a')).x).toBeGreaterThan(ax + 20)
  const by = (await item('a')).x - ax
  expect((await item('b')).x - bx).toBe(by)

  // Pull a corner to resize.
  await clearSelection(page)
  await node('pres_c').click()
  const corner = await center(
    node('pres_c').locator('.react-flow__resize-control.bottom.right.handle'),
  )
  await drag(page, corner, { x: corner.x + 40, y: corner.y + 30 })
  await expect.poll(async () => (await item('c')).width).toBeGreaterThan(110)

  // Pull the middle of a line to bend it; double-click the bend to straighten it again.
  await clearSelection(page)
  const on = await onLine(lines(page))
  await page.mouse.click(on.x, on.y)
  const start = await center(page.getByRole('button', { name: 'Add a bend' }))
  await drag(page, start, { x: start.x + 10, y: start.y + 60 })
  const bends = async () => (await saved(request, seeded)).connectors[0]?.waypoints?.length
  await expect.poll(bends).toBe(1)
  const bend = await center(page.getByRole('button', { name: /Move the bend/ }))
  await page.mouse.dblclick(bend.x, bend.y)
  await expect.poll(bends).toBe(0)
})

test('canvas drawing: two people draw at once and both keep their work', async ({
  browser,
  request,
}) => {
  const seeded = await seedArchitecture(request, 'both')
  const other = await joinOrg(request, seeded.orgSlug, 'second')
  const open = async (session: typeof other) => {
    const page = await (await browser.newContext()).newPage()
    await openStudio(page, session, seeded.arcId)
    await page.getByRole('tab', { name: 'Decorations' }).click()
    return page
  }
  const [one, two] = await Promise.all([open(seeded.session), open(other)])
  await Promise.all([
    one.getByRole('button', { name: 'Add rectangle' }).click(),
    two.getByRole('button', { name: 'Add ellipse' }).click(),
  ])
  await expect.poll(async () => (await saved(request, seeded)).items.length).toBe(2)
  await expect(shape(one)).toHaveCount(2)
  await expect(shape(two)).toHaveCount(2)
})

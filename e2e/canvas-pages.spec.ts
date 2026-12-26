import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { expect, type Page, test } from '@playwright/test'

import {
  call,
  graphOf,
  importPlan,
  invariants,
  joinAsViewer,
  openStudio,
  seedArchitecture,
} from './helpers'

const PLAN = fileURLToPath(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

const nodes = (page: Page) =>
  page.locator('.react-flow__node-resource, .react-flow__node-container')
const tab = (page: Page, name: string) =>
  page.getByTestId('page-tabs').getByRole('button', { name, exact: true })
const pageOf = (page: Page) => new URL(page.url()).searchParams.get('page')

async function open(page: Page, name: string) {
  await tab(page, name).click()
  await expect(tab(page, name)).toHaveAttribute('aria-current', 'page')
  await expect(nodes(page).first()).toBeVisible()
}

/** Where a node sits on its page, in whole flow units (positions are saved rounded). */
const at = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`).evaluate((el) => {
    const m = new DOMMatrix((el as HTMLElement).style.transform)
    return `${Math.round(m.e)},${Math.round(m.f)}`
  })

test('canvas pages: one architecture, a window and a layout per page', async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000)
  const seeded = await seedArchitecture(request, 'pages')
  await importPlan(request, seeded, readFileSync(PLAN))
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, seeded.session, seeded.arcId)
  await expect(nodes(page).first()).toBeVisible()
  const before = await invariants(request, seeded)
  const all = await nodes(page).count()

  // Every built-in page draws part of the same architecture.
  for (const name of ['Network topology', 'IAM tree', 'Service dependencies', 'Request flow']) {
    await open(page, name)
    await expect.poll(() => nodes(page).count()).toBeLessThan(all)
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) })
  }
  expect(pageOf(page)).toBe('request-flow')
  await expect(page.getByTestId('edge-step').first()).toBeVisible()
  await expect(page.getByTestId('page-legend')).toContainText('Order of the request')
  await open(page, 'IAM tree')
  await expect(page.getByTestId('page-legend')).toContainText('not editable')

  // A drag on a tree page moves the card there only, and survives a reload.
  const card = nodes(page).first()
  const id = (await card.getAttribute('data-id'))!
  const start = await at(page, id)
  const box = (await card.boundingBox())!
  const saved = page.waitForResponse((r) => r.url().includes('/ui/actions') && r.ok())
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 260, { steps: 8 })
  await page.mouse.up()
  await saved
  await expect.poll(() => at(page, id)).not.toBe(start)
  const moved = await at(page, id)
  await page.reload()
  await expect(nodes(page).first()).toBeVisible()
  await expect(tab(page, 'IAM tree')).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => at(page, id)).toBe(moved)

  // Organize works per page, as a draft first.
  await open(page, 'Service dependencies')
  await page.getByRole('button', { name: 'Organize the layout' }).click()
  await page.getByRole('menuitem', { name: /^Organize\s*Zones/ }).click()
  await page.getByTestId('apply-layout-draft').click()
  await expect(page.getByText('Layout applied')).toBeVisible()

  // A page of one's own: blank, then filled with components that exist, then renamed.
  await page.getByRole('button', { name: 'Add a page' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Launch review')
  await page.getByRole('button', { name: 'Create page' }).click()
  await expect(tab(page, 'Launch review')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText('This page is empty')).toBeVisible()
  await page.getByRole('button', { name: 'Add existing' }).click()
  await page.getByRole('option').first().click()
  await expect(nodes(page).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Options for Launch review' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Board')
  await page.getByRole('button', { name: 'Rename' }).click()
  await expect(tab(page, 'Board')).toBeVisible()

  // Take the component off the page: it stays in the architecture.
  const listed = (await nodes(page).last().getAttribute('data-id'))!
  await page.evaluate((component) => {
    const o = (
      window as unknown as {
        __octopoda: { graph: { getState: () => { select: (ids: string[]) => void } } }
      }
    ).__octopoda
    o.graph.getState().select([component])
  }, listed)
  await page.getByRole('button', { name: 'Remove from page' }).click()
  await expect(page.locator(`.react-flow__node[data-id="${listed}"]`)).toHaveCount(0)
  expect(Object.keys((await graphOf(page)).components)).toContain(listed)

  // Nothing above changed the architecture.
  expect(await invariants(request, seeded)).toEqual(before)

  // A component dropped on a page that filters it out is added, and the canvas says where it is.
  await open(page, 'Network topology')
  const canvas = page.getByTestId('canvas')
  await page.locator('[data-kind="aws_sqs_queue"]').dragTo(canvas, {
    targetPosition: { x: 110, y: 700 },
  })
  await expect(page.getByText("Network topology doesn't show it.")).toBeVisible()
  await page.getByRole('button', { name: 'Main diagram' }).last().click()

  // On a custom page the new component joins the page.
  await tab(page, 'Board').click()
  await page.locator('[data-kind="aws_sqs_queue"]').dragTo(canvas, {
    targetPosition: { x: 300, y: 300 },
  })
  await expect(nodes(page)).toHaveCount(1)
  const listedOn = async (title: string) => {
    const pages = await call<{ title: string; content?: { components?: string[] } }[]>(
      request,
      seeded,
      'GET',
      `/v1/architectures/${seeded.arcId}/pages`,
    )
    return pages.find((p) => p.title === title)?.content?.components ?? []
  }
  await expect.poll(() => listedOn('Board')).toHaveLength(1)
  const [added] = await listedOn('Board')
  await expect(page.locator(`.react-flow__node[data-id="${added}"]`)).toBeVisible()

  // Deleting the page leaves its components.
  await page.getByRole('button', { name: 'Options for Board' }).click()
  await page.getByRole('menuitem', { name: 'Delete page' }).click()
  await page.getByRole('button', { name: 'Delete page' }).click()
  await expect(tab(page, 'Board')).toHaveCount(0)
  await expect(tab(page, 'Main diagram')).toHaveAttribute('aria-current', 'page')
})

test('canvas pages: a viewer looks and changes nothing', async ({ browser, request }) => {
  const seeded = await seedArchitecture(request, 'pagesv')
  await importPlan(request, seeded, readFileSync(PLAN))
  const viewer = await joinAsViewer(request, seeded)
  const page = await (await browser.newContext()).newPage()
  await openStudio(page, viewer, seeded.arcId)
  await open(page, 'Network topology')
  await expect(page.getByRole('button', { name: 'Add a page' })).toHaveCount(0)
  const refused = await request.post(`/v1/architectures/${seeded.arcId}/pages`, {
    headers: { Authorization: `Bearer ${viewer.accessToken}` },
    data: { title: 'x' },
  })
  expect(refused.status()).toBe(403)
})

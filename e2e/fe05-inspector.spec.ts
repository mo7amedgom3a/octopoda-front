import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { graphOf, importPlan, joinAsViewer, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

test('FE-05: inspector edits, provenance, read-only fields, viewers, deep link', async ({
  browser,
  request,
}) => {
  // A Terraform import runs on the backend worker; give it room when tests run in parallel.
  test.setTimeout(90_000)
  const seeded = await seedArchitecture(request, 'fe05')
  await importPlan(request, seeded, PLAN)
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, seeded.session, seeded.arcId)

  const g = (await graphOf(page)) as unknown as {
    components: Record<string, { kind: string; name: string }>
  }
  const [lambdaId] = Object.entries(g.components).find(([, c]) => c.kind === 'aws_lambda_function')!

  // Select the Lambda on the canvas → the Record tab shows its inspector.
  await page.locator(`.react-flow__node[data-id="${lambdaId}"]`).click()
  const record = page.getByTestId('component-record')
  await expect(record.getByRole('heading', { name: 'orders' })).toBeVisible()
  const memory = record.locator('[data-field="memory_size"]')
  await expect(memory.getByRole('button', { name: /History of Memory/ })).toContainText(
    'Imported from Terraform',
  )

  // Unknown / nested blocks are read-only with a reason.
  await expect(
    record.locator('[data-field="environment"]').getByLabel(/Edit it in .octo/),
  ).toBeVisible()

  // Edit memory size → one update; the graph and the field's provenance change.
  await memory.locator('input').fill('1536')
  await record.getByRole('button', { name: 'Save changes' }).click()
  await expect
    .poll(async () => {
      const graph = (await graphOf(page)) as unknown as {
        components: Record<string, { overrides: Record<string, unknown> }>
      }
      return graph.components[lambdaId]!.overrides.memory_size
    })
    .toBe(1536)
  await expect(memory.getByRole('button', { name: /History of Memory/ })).toContainText(
    'Edited on canvas',
  )
  await expect(record.getByRole('button', { name: 'Save changes' })).toHaveCount(0)

  // Provenance keeps the latest writer per field: memory is now ours, timeout is still Terraform's.
  await memory.getByRole('button', { name: /History of Memory/ }).click()
  const history = page.getByRole('dialog')
  await expect(history).toContainText('Edited on canvas')
  await expect(history).toContainText(/rev \d+/)
  await page.keyboard.press('Escape')
  await expect(
    record.locator('[data-field="timeout"]').getByRole('button', { name: /History of Timeout/ }),
  ).toContainText('Imported from Terraform')

  // Out-of-range values are refused before anything is sent.
  await memory.locator('input').fill('64')
  await record.getByRole('button', { name: 'Save changes' }).click()
  await expect(memory).toContainText('must be at least 128')
  await record.getByRole('button', { name: 'Discard' }).click()

  // Rename from the inspector updates the node on the canvas.
  await record.getByLabel('Name', { exact: true }).fill('orders-api-handler')
  await record.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator(`.react-flow__node[data-id="${lambdaId}"]`)).toContainText(
    'orders-api-handler',
  )

  // Deep link renders the same record.
  await page.goto(`/architectures/${seeded.arcId}/components/${lambdaId}`)
  await expect(
    page.getByTestId('component-record').getByRole('heading', { name: 'orders-api-handler' }),
  ).toBeVisible()

  // Viewers see the record, read-only.
  const viewer = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(
    viewer,
    await joinAsViewer(request, seeded),
    `${seeded.arcId}/components/${lambdaId}`,
  )
  const vr = viewer.getByTestId('component-record')
  await expect(vr.getByLabel('Name', { exact: true })).toBeDisabled()
  await expect(vr.locator('[data-field="memory_size"] input')).toBeDisabled()
  await expect(vr.getByRole('button', { name: /Delete/ })).toHaveCount(0)
})

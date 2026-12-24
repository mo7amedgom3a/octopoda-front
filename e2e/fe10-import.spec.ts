import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { graphOf, joinAsViewer, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

test('FE-10: import a Terraform plan → progress → report → review → accept', async ({
  browser,
  request,
}) => {
  test.setTimeout(90_000)
  const s = await seedArchitecture(request, 'fe10')
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)
  await page.getByRole('link', { name: 'Imports', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Import from Terraform' })).toBeVisible()
  const file = page.getByLabel('Terraform plan (JSON)')

  // Not JSON by name: refused before upload.
  await file.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') })
  await expect(page.getByRole('alert')).toContainText('isn’t JSON')

  // JSON but not a plan: the server says why.
  await file.setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello": 1}'),
  })
  await expect(page.getByRole('alert')).toContainText('terraform show -json')

  // The real plan: one progress line, then the report.
  await file.setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: PLAN })
  await expect(page).toHaveURL(/[?&]job=imp_/)
  const job = page.getByTestId('import-job')
  await expect(job.getByRole('button', { name: /Import finished/ })).toBeVisible({
    timeout: 30_000,
  })
  await expect(job.getByLabel('Coverage')).toContainText(/\d+ of \d+ resources mapped/)
  await job.getByRole('button', { name: /Import finished/ }).click()
  await expect(job.getByText('Remove secrets')).toBeVisible()
  await expect(job.getByText('Prepare the proposal')).toBeVisible()
  await expect(job.getByLabel('done')).toHaveCount(4) // the header + three steps

  // Review → the ghost proposal on the canvas, sourced from the import → Accept.
  await job.getByRole('button', { name: 'Review proposal' }).click()
  await expect(page).toHaveURL(/[?&]proposal=prp_/)
  await expect(
    page.getByTestId('ghost-canvas').locator('[data-diff="added"]').first(),
  ).toBeVisible()
  const detail = page.getByTestId('proposal-detail')
  await expect(detail.getByText('Import', { exact: true })).toBeVisible()
  await detail.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByText(/now at revision \d+/)).toBeVisible()
  await expect
    .poll(async () => Object.keys((await graphOf(page)).components).length)
    .toBeGreaterThan(10)

  // Back to the report (a reload of the same link): it knows the proposal was accepted.
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/[?&]job=imp_/)
  await expect(page.getByRole('link', { name: /Proposal accepted/ })).toBeVisible()

  // Viewers can't import.
  const viewer = await (
    await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  ).newPage()
  await openStudio(viewer, await joinAsViewer(request, s), `${s.arcId}/imports`)
  await expect(viewer.getByText('Importing needs the engineer role.')).toBeVisible()
  await expect(viewer.getByRole('button', { name: 'Choose file' })).toBeDisabled()
})

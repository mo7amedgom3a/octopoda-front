import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

/** M-FE-11: the versions page builds and downloads the Terraform module for a version. */
test('FE-11: export a version as a Terraform zip', async ({ browser, request }) => {
  test.setTimeout(180_000)
  const s = await seedArchitecture(request, 'fe11')
  await importPlan(request, s, PLAN)

  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true })
  const page = await context.newPage()
  await openStudio(page, s.session, s.arcId)
  await page.goto(`/architectures/${s.arcId}/versions`)
  await expect(page.getByTestId('version-compare')).toBeVisible({ timeout: 20_000 })

  const download = page.waitForEvent('download', { timeout: 120_000 })
  await page.getByTestId('export-terraform').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.zip$/)
  const path = await file.path()
  expect(path).toBeTruthy()
})

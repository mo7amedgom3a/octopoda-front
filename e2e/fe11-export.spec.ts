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

  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    acceptDownloads: true,
  })
  const page = await context.newPage()
  await openStudio(page, s.session, s.arcId)
  await page.goto(`/architectures/${s.arcId}/versions`)
  await expect(page.getByTestId('version-compare')).toBeVisible({ timeout: 20_000 })

  // The preview renders the module in Monaco with a file tree.
  await page.getByTestId('preview-terraform').click()
  await expect(page.getByTestId('terraform-preview')).toBeVisible({ timeout: 30_000 })
  // A root module plus one module per domain.
  const tree = page.getByTestId('terraform-file-tree')
  await expect(tree).toContainText('modules')
  await expect(tree.locator('[data-path="main.tf"]')).toBeVisible()
  await expect(tree.locator('[data-path="providers.tf"]')).toBeVisible()
  await expect(tree.locator('[data-path="modules/compute/main.tf"]')).toBeVisible()
  await expect(tree.locator('img').first()).toBeVisible()
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 30_000 })
  await tree.locator('[data-path="modules/network/main.tf"] button').click()
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as {
            __monaco?: { editor: { getModels: () => { getValue: () => string }[] } }
          }
        ).__monaco?.editor
          .getModels()
          .some((model) => model.getValue().includes('aws_vpc')),
      ),
    )
    .toBe(true)

  const download = page.waitForEvent('download', { timeout: 120_000 })
  await page.getByTestId('preview-download').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.zip$/)
  const path = await file.path()
  expect(path).toBeTruthy()

  // The studio has a first-class Terraform tab with the same Monaco view and file tabs.
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('terraform-preview')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Terraform' }).locator('img')).toBeVisible()
  await page.getByRole('link', { name: 'Terraform' }).click()
  await expect(page).toHaveURL(/\/terraform$/)
  await expect(page.getByTestId('terraform-screen')).toBeVisible({ timeout: 20_000 })
  // Live by default: the page follows the head, not a frozen version.
  await expect(page.getByTestId('terraform-source-hint')).toContainText('Live')
  await expect(page.getByTestId('terraform-tabs')).toContainText('main.tf')
  const studioTree = page.getByTestId('terraform-file-tree')
  await studioTree.locator('[data-path="modules/compute/main.tf"] button').click()
  await expect(page.getByTestId('terraform-tabs')).toContainText('modules/compute/main.tf')
  await studioTree.locator('[data-path="modules/network/main.tf"] button').click()
  await expect(page.getByTestId('terraform-tabs')).toContainText('modules/network/main.tf')
})

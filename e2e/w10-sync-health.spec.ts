/**
 * W10 for FE-12: "is everything fresh?". A Terraform import records an adapter attempt; the studio
 * header's sync chip opens Sync Health, which lists the attempt (filterable, opening to its change
 * set) and the adapter registry.
 */
import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

test('W10: sync health shows adapter attempts and the registry', async ({ browser, request }) => {
  test.setTimeout(120_000)
  const s = await seedArchitecture(request, 'w10')
  await importPlan(request, s, PLAN)

  const page = await (
    await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)

  // The header chip leads to Sync Health.
  await page.getByTestId('sync-chip').click()
  await expect(page).toHaveURL(new RegExp(`/architectures/${s.arcId}/sync-health`))

  // The import is in the attempt history and opens to its change set.
  const attempts = page.getByTestId('sync-attempts')
  const row = attempts.getByTestId('sync-attempt').filter({ hasText: 'Terraform import' }).first()
  await expect(row).toBeVisible({ timeout: 20_000 })
  await expect(row).toContainText('succeeded')
  await row.getByRole('button').first().click()
  await expect(row).toContainText('Change set')

  // Filtering to another adapter hides it.
  await attempts.getByRole('combobox', { name: 'Adapter' }).click()
  await page.getByRole('option', { name: 'Security scanners' }).click()
  await expect(
    attempts.getByTestId('sync-attempt').filter({ hasText: 'Terraform import' }),
  ).toHaveCount(0)
  await attempts.getByRole('combobox', { name: 'Adapter' }).click()
  await page.getByRole('option', { name: 'Terraform import' }).click()
  await expect(row).toBeVisible()

  // The registry lists every adapter with what it does.
  const registry = page.getByTestId('adapter-registry')
  await expect(registry).toContainText('Terraform import')
  await expect(registry).toContainText('import.plan_json')
  await expect(registry).toContainText('Security scanners')
})

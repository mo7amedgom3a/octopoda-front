import { expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

const REPO = 'octopoda-examples/orders-infra'

/**
 * Git phase 3 (G7): bind a repository → onboarding (import, then assessment) → two-way sync state
 * → the sync-health timeline. Mock provider: a fixture repository, no GitHub. Nothing is applied.
 */
test('git: connect → onboarding report → sync state → sync health', async ({ browser, request }) => {
  // The assessment scans the head and the proposal in the sandbox.
  test.setTimeout(300_000)
  const s = await seedArchitecture(request, 'git3')
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 } })).newPage()
  await openStudio(page, s.session, s.arcId)
  await page.getByRole('link', { name: 'Git', exact: true }).click()

  // Bind the fixture repository: onboarding starts on its own.
  const connect = page.getByTestId('git-connect')
  await expect(connect).toBeVisible()
  await page.getByLabel('Provider').click()
  await page.getByRole('option', { name: 'Mock fixtures' }).click()
  await page.getByLabel('Fixture repository').click()
  await page.getByRole('option', { name: REPO }).click()
  await page.getByRole('button', { name: 'Bind repository' }).click()

  const onboarding = page.getByTestId('git-onboarding')
  await expect(onboarding).toBeVisible()
  await expect(onboarding.getByTestId('git-onboarding-steps')).toContainText('Read the repository')
  // Terraform at the root: the import path, then the assessment, then the report.
  await expect(onboarding.getByText('Terraform imported')).toBeVisible({ timeout: 60_000 })
  await expect(onboarding.getByRole('button', { name: 'Run again' })).toBeVisible({ timeout: 240_000 })
  await expect(onboarding.getByTestId('git-inventory')).toContainText('terraform')
  const proposal = onboarding.getByRole('link', { name: /^prp_/ })
  await expect(proposal).toBeVisible()
  await expect(onboarding).toContainText('Nothing was applied')
  await expect(onboarding.getByTestId('git-assessment').or(onboarding.getByText(/did not run/))).toBeVisible()

  // Two-way state: the first import waits for a person (never auto-applied).
  const state = page.getByTestId('git-sync-state')
  await expect(state.getByTestId('git-state-badge')).toHaveText('Git ahead')
  const outcome = state.getByTestId('git-auto-apply')
  await expect(outcome).toContainText('the first import of a repository is always reviewed by a person')
  await expect(outcome.getByRole('link', { name: /^Review prp_/ })).toBeVisible()
  await expect(state.getByLabel('Auto-apply clean merges')).toBeChecked()

  // The sync-health page shows the same state and the sync timeline.
  await page.getByRole('link', { name: 'Sync health', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sync health' })).toBeVisible()
  await expect(page.getByTestId('git-sync-timeline')).toContainText('held for review')
  await expect(page.getByTestId('git-state-badge')).toHaveText('Git ahead')
})

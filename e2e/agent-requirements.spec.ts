import { expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

/**
 * Design from a GitHub repo, human in the loop (durable runtime only: Temporal worker +
 * `AGENTS_DURABLE=true`, and GitHub reachable from the worker):
 *   E2E_DURABLE=1 pnpm e2e e2e/agent-requirements.spec.ts
 *
 * The agent reads the repo and says what it found, asks the requirements as choices (never an open
 * question), shows the design and only proposes after "Create the proposal".
 */
test.skip(
  process.env.E2E_DURABLE !== '1',
  'needs the durable runtime (AGENTS_DURABLE=true + worker)',
)

const REPO = 'https://github.com/AymanMahmoud33/dar-al-oud-store'

test('repo → requirement choices → design review → proposal', async ({ browser, request }) => {
  test.setTimeout(420_000)
  const s = await seedArchitecture(request, 'req')
  const page = await (
    await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)

  await page.getByRole('link', { name: 'Agent' }).click()
  await page.getByRole('button', { name: /^Agent: / }).click()
  await page.getByRole('menuitem', { name: /Planner/ }).click()
  await page.getByLabel('Message the agent').fill(`Design an AWS architecture for ${REPO}`)
  await page.getByRole('button', { name: 'Send message' }).click()

  // 1 · It read the repo and asks the requirements as choices.
  const ask = page.locator(
    '[data-testid="agent-interrupt"][data-kind="choices"][data-state="open"]',
  )
  await expect(ask).toContainText('Pick your requirements', { timeout: 180_000 })
  await expect(page.getByText(/What I found/)).toBeVisible()
  await expect(ask.locator('fieldset[data-question="budget"]')).toBeVisible()
  await expect(ask.getByRole('textbox', { name: /budget/i })).toHaveCount(0) // choices, not text
  await expect(page.getByLabel('Message the agent')).toBeDisabled()

  await ask.getByRole('button', { name: /Use suggested/ }).click()
  await ask.locator('fieldset[data-question="budget"] [data-option="lt50"]').click()
  await ask.getByRole('button', { name: /Send answers/ }).click()

  // 2 · The design is shown for review; nothing is proposed yet.
  const review = page.locator(
    '[data-testid="agent-interrupt"][data-stage="review"][data-state="open"]',
  )
  await expect(review).toBeVisible({ timeout: 180_000 })
  await expect(page.getByText(/Design \(lean\)/)).toBeVisible()
  await expect(page.getByTestId('agent-proposal')).toHaveCount(0)

  // 3 · Create it: a proposal sized for the answers, with Aurora and the live Terraform diff.
  await review.getByRole('button', { name: 'Create the proposal' }).click()
  await expect(page.getByTestId('agent-proposal')).toHaveCount(1, { timeout: 180_000 })
  await expect(page.getByTestId('agent-requirements')).toContainText('Under $50')
  await expect(page.getByTestId('agent-terraform')).toBeVisible()
})

import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

/**
 * M-FE-17 against the durable runtime (Temporal worker + `AGENTS_DURABLE=true`).
 *
 * The default e2e stack runs the mock runtime, which never interrupts; this spec is opt-in:
 *   E2E_DURABLE=1 pnpm e2e e2e/fe17-interrupt.spec.ts
 */
test.skip(
  process.env.E2E_DURABLE !== '1',
  'needs the durable runtime (AGENTS_DURABLE=true + worker)',
)

test('FE-17: approval interrupt, reload while waiting, resume to a proposal', async ({
  browser,
  request,
}) => {
  test.setTimeout(300_000)
  const s = await seedArchitecture(request, 'fe17')
  await importPlan(request, s, PLAN)

  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  const page = await context.newPage()
  await openStudio(page, s.session, s.arcId)

  await page.getByRole('link', { name: 'Agent' }).click()
  await expect(page).toHaveURL(/\/agent$/)
  await page.getByRole('button', { name: /^Agent: / }).click()
  // The orders fixture imports two `generic` resources, so A7 is offered.
  await expect(page.getByRole('menuitem', { name: /Import classifier/ })).toBeEnabled()
  await page.getByRole('menuitem', { name: /Planner/ }).click()
  await page
    .getByLabel('Message the agent')
    .fill(
      'Remove the orders Lambda function (the aws_lambda_function component with handle `orders`). We no longer need it.',
    )
  await page.getByRole('button', { name: 'Send message' }).click()

  // The durable run stops before proposing a destructive change.
  const card = page.getByTestId('agent-interrupt')
  await expect(card).toContainText('Approval needed', { timeout: 120_000 })

  // A reload has no live run: the transcript's pending interrupt must bring the card back.
  await page.reload()
  await expect(page.getByTestId('agent-interrupt')).toContainText('Approval needed', {
    timeout: 30_000,
  })
  await expect(page.getByLabel('Message the agent')).toBeDisabled()

  await page.getByRole('button', { name: 'Approve' }).click()
  const proposal = page.getByTestId('agent-proposal')
  await expect(proposal).toHaveCount(1, { timeout: 150_000 })
  await expect(page.getByText('langgraph')).toBeVisible()
  await expect(page.getByTestId('agent-verify')).toBeVisible()
})

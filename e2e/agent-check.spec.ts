import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

/**
 * Phase D: an agent's sandbox check streams into the chat, read-only, then keeps its output.
 *
 * Needs the LangGraph runtime with `AGENTS_SANDBOX_VERIFY=true`, so it is opt-in. With scans on
 * the node sandbox (`EVIDENCE_SANDBOX_BACKEND=http`) the check streams live; with `execution` the
 * chat waits for its saved output:
 *   E2E_LIVE_SANDBOX=1 pnpm e2e e2e/agent-check.spec.ts
 */
test.skip(
  process.env.E2E_LIVE_SANDBOX !== '1',
  'needs the LangGraph runtime with sandbox verify and the node sandbox',
)

test('agent check: the sandbox streams into the chat, then "Show output" replays it', async ({
  browser,
  request,
}) => {
  test.setTimeout(300_000)
  const s = await seedArchitecture(request, 'agchk')
  await importPlan(request, s, PLAN)

  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  const page = await context.newPage()
  await openStudio(page, s.session, s.arcId)

  await page.getByRole('link', { name: 'Agent' }).click()
  await page.getByRole('button', { name: /^Agent: / }).click()
  await page.getByRole('menuitem', { name: /Architect/ }).click()
  await page.getByLabel('Message the agent').fill('Add an SQS queue for payment events')
  await page.getByRole('button', { name: 'Send message' }).click()

  // While the check runs, its shell streams read-only under the tool step. A fast check can end
  // before this shows, so either the live view or the saved output proves the stream arrived.
  const live = page.getByTestId('check-terminal')
  const showOutput = page.getByRole('button', { name: 'Show output' })
  await expect(live.or(showOutput).first()).toBeVisible({ timeout: 240_000 })
  if (await live.isVisible()) {
    await expect(live).toHaveAttribute('data-mode', 'view')
    // Live on the node sandbox; a deployment without one waits for the saved output instead.
    await expect(live).toContainText(/read-only|live output is not available here/)
    // "Open in dock" watches the same sandbox from a dock tab (also read-only), if the check is
    // still running by now.
    const opened = await live
      .getByRole('button', { name: 'Open in dock' })
      .click({ timeout: 3_000 })
      .then(() => true)
      .catch(() => false)
    if (opened) {
      const docked = page.getByTestId('dock-terminal-check')
      await expect(docked).toBeVisible()
      await expect(docked).toHaveAttribute('data-mode', /view|replay/)
    }
  }

  // Once it has finished: the step collapses to its result plus the saved session.
  await expect(showOutput).toBeVisible({ timeout: 240_000 })
  await showOutput.click()
  const replay = page.getByTestId('check-replay')
  await expect(replay).toHaveAttribute('data-mode', 'replay')
  await expect(replay).toContainText('$ tofu', { timeout: 10_000 })

  await context.close()
})

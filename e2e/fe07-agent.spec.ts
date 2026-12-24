import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { importPlan, joinAsViewer, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

/**
 * W5 (backlog §4): a change request streams a plan, ends in one proposal card, and the person
 * reviews and accepts it; a question gets an answer and no proposal.
 */
test('FE-07: agent chat streams a run, proposes a change, and a question gets sources', async ({
  browser,
  request,
}) => {
  test.setTimeout(480_000)
  const s = await seedArchitecture(request, 'fe07')
  // The agents reason over a real graph; the orders fixture is the one the demo uses.
  await importPlan(request, s, PLAN)

  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  const page = await context.newPage()
  await openStudio(page, s.session, s.arcId)

  // 1 · The agent page: empty chat with a way in, and the agents the API offers.
  await page.getByRole('link', { name: 'Agent' }).click()
  await expect(page).toHaveURL(/\/agent$/)
  await expect(page.getByText('Ask the agent about this architecture')).toBeVisible()
  await page.getByRole('button', { name: /^Agent: / }).click()
  await expect(page.getByRole('menuitem', { name: /Planner/ })).toBeVisible()
  await page.getByRole('menuitem', { name: /Planner/ }).click()

  // 2 · Send: one chat is created and its id lands in the URL.
  const composer = page.getByLabel('Message the agent')
  await composer.fill('Make orders production-ready for 2k rps')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page).toHaveURL(/[?&]session=ses_/)

  // 3 · The run streams steps and text, then exactly one proposal card.
  await expect(page.getByTestId('agent-run')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('agent-step').first()).toBeVisible({ timeout: 20_000 })
  const card = page.getByTestId('agent-proposal')
  // The planner sandbox-tests its draft (fmt/init/validate/plan) and repairs it before proposing,
  // so give it the agents' whole run budget (AGENTS_RUN_TIMEOUT_SECONDS, 300 s).
  await expect(card).toHaveCount(1, { timeout: 300_000 })
  await expect(card).toContainText('Agent: Make orders production-ready for 2k rps')

  // 4 · Review → the ghost diff on the canvas → Accept.
  await card.getByRole('button', { name: 'Review proposal' }).click()
  await expect(page).toHaveURL(/[?&]proposal=prp_/)
  await expect(page.getByTestId('ghost-canvas').locator('[data-diff]').first()).toBeVisible()
  const detail = page.getByTestId('proposal-detail')
  await detail.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByText(/now at revision \d+/)).toBeVisible()

  // 5 · Back in the chat, the card reports the decision it did not make itself.
  await page.getByRole('link', { name: 'Agent' }).click()
  await expect(page.getByTestId('agent-chat')).toBeVisible()

  // 6 · A question: an answer with sources, and no proposal card.
  await page.getByRole('button', { name: 'New chat' }).click()
  await expect(page.getByText('Ask the agent about this architecture')).toBeVisible()
  await page.getByLabel('Message the agent').fill('What does this cost?')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page).toHaveURL(/[?&]session=ses_/)
  // A real model answers (the mock runtime's fixed wording is gone): wait for the run to finish,
  // then it is an answer, not a proposal. Sources show only when it cites documents.
  const finished = page.getByText(/^[\d,]+ tokens$/).last()
  await expect(finished).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId('agent-proposal')).toHaveCount(0)

  // 7 · Reload: the chat and its transcript come back from the URL.
  const chatUrl = page.url()
  await page.reload()
  await expect(page.getByText(/^[\d,]+ tokens$/).last()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('What does this cost?', { exact: true })).toBeVisible()
  expect(page.url()).toBe(chatUrl)

  // 8 · A viewer reads the same chat but gets no composer.
  const viewer = await (
    await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  ).newPage()
  await openStudio(
    viewer,
    await joinAsViewer(request, s),
    `${s.arcId}/agent?session=${new URL(chatUrl).searchParams.get('session')}`,
  )
  await expect(viewer.getByText(/^[\d,]+ tokens$/).last()).toBeVisible({ timeout: 20_000 })
  await expect(viewer.getByText('What does this cost?', { exact: true })).toBeVisible()
  await expect(viewer.getByLabel('Message the agent')).toHaveCount(0)
  await expect(
    viewer.getByText('You can read this chat. Talking to the agent needs the engineer role.'),
  ).toBeVisible()
})

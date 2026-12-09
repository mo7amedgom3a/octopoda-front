import { expect, test } from '@playwright/test'

import { seedArchitecture } from './helpers'

/**
 * M-FE-15 / W11 · Organization settings: create an MCP token, copy a client command, revoke it.
 * Runs against the real backend (see playwright.config.ts).
 */
test('connects an agent with a new MCP token, then revokes it', async ({ page, request }) => {
  const seed = await seedArchitecture(request, 'fe15')
  await page.addInitScript((session) => {
    localStorage.setItem(
      'octopoda-session',
      JSON.stringify({
        state: {
          token: session.accessToken,
          email: 'e2e',
          org: session.organization,
          role: session.role,
          scopes: session.scopes,
        },
        version: 2,
      }),
    )
  }, seed.session)

  await page.goto(`/orgs/${seed.orgSlug}/settings`)
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'MCP endpoint' })).toBeVisible()
  await expect(page.getByText(/claude mcp add --transport http octopoda/)).toBeVisible()
  // Before a token exists the recipe shows the placeholder.
  await expect(page.getByText(/Bearer oct_…/).first()).toBeVisible()

  await page.getByRole('button', { name: /New token/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('New MCP token')).toBeVisible()
  await dialog.getByRole('button', { name: 'Create token' }).click()
  await expect(dialog.getByText('Token created')).toBeVisible()
  const secret = await dialog.locator('pre').first().innerText()
  expect(secret).toMatch(/^oct_/)

  await dialog.getByRole('button', { name: /saved it/ }).click()
  await expect(dialog).toBeHidden()
  // The snippet now carries the real token instead of the placeholder.
  await expect(page.getByText(new RegExp(`Bearer ${secret.slice(0, 12)}`)).first()).toBeVisible()

  await page.getByRole('tab', { name: /API tokens/ }).click()
  await expect(page.getByText('Claude Code').first()).toBeVisible()
  await page.getByRole('button', { name: 'Revoke' }).first().click()
  await page.getByRole('button', { name: 'Revoke token' }).click()
  await expect(page.getByText('Revoked').first()).toBeVisible()
})

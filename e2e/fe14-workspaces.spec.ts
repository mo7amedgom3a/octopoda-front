/**
 * M-FE-14: the project Workspaces page. A workspace is provisioned on the sandbox node, a shell
 * runs a command in it, then it is stopped, started again and deleted.
 *
 * Opt-in (`E2E_SANDBOX=1`): it needs the Temporal worker and a sandbox node (locally
 * `make local-sandbox` in octopoda-execution-engine plus `python -m app.worker.main`).
 */
import { expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

test.skip(
  process.env.E2E_SANDBOX !== '1',
  'needs the Temporal worker and a sandbox node: set E2E_SANDBOX=1',
)

test('FE-14: create a workspace, use its shell, stop, start and delete it', async ({
  browser,
  request,
}) => {
  test.setTimeout(240_000)
  const s = await seedArchitecture(request, 'fe14')
  const page = await (
    await browser.newContext({ viewport: { width: 1400, height: 900 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)

  await page.goto(`/projects/${s.projectId}`)
  await page.getByRole('link', { name: 'Workspaces' }).click()
  await expect(page).toHaveURL(new RegExp(`/projects/${s.projectId}/workspaces`))
  await expect(page.getByText('No workspaces')).toBeVisible()

  await page.getByRole('button', { name: 'New workspace' }).click()
  const row = page.getByTestId('workspace-row').first()
  await expect(row).toContainText('Ready', { timeout: 90_000 })

  // A shell into it.
  await row.getByRole('button', { name: 'Shell' }).click()
  const terminal = page.getByTestId('workspace-terminal')
  await expect(terminal.locator('.xterm-rows')).toContainText('octopoda:~$', { timeout: 30_000 })
  await terminal.locator('.xterm').click()
  await page.keyboard.type('echo fe14-$((6*7))\n')
  await expect(terminal.locator('.xterm-rows')).toContainText('fe14-42')
  await page.keyboard.press('Escape')
  await expect(terminal).toBeHidden()

  await row.getByRole('button', { name: 'Stop' }).click()
  await expect(row).toContainText('Stopped', { timeout: 60_000 })
  await row.getByRole('button', { name: 'Start' }).click()
  await expect(row).toContainText('Ready', { timeout: 90_000 })

  await row.getByRole('button', { name: 'Delete workspace' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('No workspaces')).toBeVisible({ timeout: 30_000 })
})

import { expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

/** Terminal dock (phase A): toggle, full page, and it stays put across studio pages. */
test('terminal dock: ⌃` toggles it, the Terminal page shows it full height', async ({
  page,
  request,
}) => {
  const s = await seedArchitecture(request, 'term')
  await page.setViewportSize({ width: 1440, height: 900 })
  await openStudio(page, s.session, s.arcId)
  const nav = page.getByRole('navigation', { name: 'Main' })
  const dock = page.getByTestId('terminal-dock')

  await nav.getByRole('link', { name: 'Versions' }).click()
  await expect(dock).toBeHidden()

  // ⌃` opens it; it says what will appear there.
  await page.keyboard.press('Control+Backquote')
  await expect(dock).toBeVisible()
  await expect(dock).toHaveAttribute('data-variant', 'drawer')
  await expect(dock.getByText('No terminals open. Scans stream here while they run.')).toBeVisible()

  // It stays open while moving between studio pages.
  await nav.getByRole('link', { name: 'Proposals' }).click()
  await expect(dock).toBeVisible()

  // Full page: the same dock, at full height, with the side panel hidden.
  await dock.getByRole('link', { name: 'Open the Terminal page' }).click()
  await expect(page).toHaveURL(/\/terminal$/)
  await expect(dock).toHaveAttribute('data-variant', 'page')
  await expect(page.getByRole('heading', { name: 'Terminal', exact: true })).toBeVisible()
  await expect(page.getByText('No terminals open', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /terminal/i, pressed: true })).toHaveCount(0)

  // Back on a page, the header button and ⌃` hide it.
  await nav.getByRole('link', { name: 'Versions' }).click()
  await expect(dock).toHaveAttribute('data-variant', 'drawer')
  await page.getByRole('button', { name: 'Hide the terminal' }).first().click()
  await expect(dock).toBeHidden()
  await page.keyboard.press('Control+Backquote')
  await expect(dock).toBeVisible()
})

/**
 * Sandbox (phase B) against a stubbed workspace API: the real sandbox needs the execution node,
 * so this checks the page's flow (start → first shell → quick commands → Load Terraform).
 */
test('sandbox: start one, a shell opens, quick commands and Load Terraform', async ({
  page,
  request,
}) => {
  const s = await seedArchitecture(request, 'sbx')
  await page.setViewportSize({ width: 1440, height: 900 })
  const now = Date.now()
  const workspace = {
    id: 'ws_01M8XE2ETEST000000000000S',
    projectId: s.projectId,
    architectureId: s.arcId,
    status: 'pending',
    profile: 'small',
    image: 'workbench',
    runtime: null,
    nodeId: null,
    error: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    readyAt: null,
    expiresAt: new Date(now + 60 * 60_000).toISOString(),
    deletedAt: null,
  }
  let created = false
  let polls = 0
  const loads: unknown[] = []
  await page.route('**/v1/architectures/*/workspace', (route) => {
    if (!created) {
      return route.fulfill({
        status: 404,
        json: { error: { code: 'OCTO_EXEC_NOT_FOUND', message: 'No sandbox is open' } },
      })
    }
    polls += 1
    return route.fulfill({ json: { ...workspace, status: polls > 1 ? 'ready' : 'provisioning' } })
  })
  await page.route('**/v1/projects/*/workspaces', (route) => {
    created = true
    expect(route.request().postDataJSON()).toMatchObject({
      image: 'workbench',
      architecture: s.arcId,
    })
    return route.fulfill({ status: 202, json: workspace })
  })
  await page.route('**/v1/workspaces/*/files', (route) => {
    loads.push(route.request().postDataJSON())
    return route.fulfill({
      json: { path: '/workspace/a', files: 2, bytes: 900, source: 'the live head' },
    })
  })
  // No node here: the shell's ticket fails, and the tab says so.
  await page.route('**/v1/workspaces/*/terminal-ticket', (route) =>
    route.fulfill({
      status: 503,
      json: { error: { code: 'OCTO_EXEC_UNAVAILABLE', message: 'No execution node in this test' } },
    }),
  )

  await openStudio(page, s.session, s.arcId)
  await page.goto(`/architectures/${s.arcId}/terminal`)
  const dock = page.getByTestId('terminal-dock')
  await expect(dock.getByText('No terminals open', { exact: true })).toBeVisible()

  await dock.getByRole('button', { name: 'Start a sandbox' }).click()
  // Starting → ready: the first shell opens by itself, with the quick commands above it.
  await expect(dock.getByRole('tab', { name: /Shell 1/ })).toBeVisible({ timeout: 15_000 })
  const controls = dock.getByTestId('sandbox-controls')
  await expect(controls).toHaveAttribute('data-phase', 'ready')
  await expect(controls).toContainText(/min left/)
  await expect(dock.getByRole('toolbar', { name: 'Quick commands' })).toBeVisible()
  await expect(dock.getByTestId('dock-terminal-shell')).toContainText(
    'No execution node in this test',
  )

  // A second shell, then Load Terraform (the current design).
  await controls.getByRole('button', { name: 'New shell' }).click()
  await expect(dock.getByRole('tab', { name: /Shell 2/ })).toBeVisible()
  await controls.getByRole('button', { name: 'Load Terraform' }).click()
  await page.getByRole('menuitem', { name: /Current design/ }).click()
  await expect(page.getByText('Copied the current design to /workspace/a (2 files).')).toBeVisible()
  expect(loads).toEqual([{ architecture: s.arcId }])
})

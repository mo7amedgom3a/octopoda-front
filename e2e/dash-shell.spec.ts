import { expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

/** Dashboard shell: the context-aware sidebar, its collapse rules, and the org dashboards. */
test('sidebar: architecture sections, canvas collapse, ⌘B, back to org', async ({
  page,
  request,
}) => {
  const s = await seedArchitecture(request, 'dash')
  await page.setViewportSize({ width: 1440, height: 900 })
  await openStudio(page, s.session, s.arcId)
  const nav = page.getByRole('navigation', { name: 'Main' })

  // On the canvas the sidebar is an icon rail; links keep their names.
  await expect(nav.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Versions' })).toBeVisible()

  // ⌘B expands it, and the architecture's sections show their labels.
  // Playwright's Chromium swallows Meta+B; the `mod` binding also answers Ctrl+B.
  await page.keyboard.press('Control+b')
  await expect(nav.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible()
  for (const group of ['Design', 'Review', 'Quality', 'Operations']) {
    await expect(nav.getByRole('group', { name: group })).toBeVisible()
  }

  // Overview: the architecture's page of record.
  await nav.getByRole('link', { name: 'Overview' }).click()
  await expect(page).toHaveURL(/\/overview$/)
  await expect(
    page.getByRole('main').getByRole('heading', { name: 'a', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Monthly estimate', { exact: true })).toBeVisible()
  await expect(page.getByText('Cost by version', { exact: true })).toBeVisible()

  // Away from the canvas the sidebar is expanded by default.
  await expect(nav.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible()

  // Back to the project: org mode again.
  await nav.getByRole('link', { name: 'p', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/projects/${s.projectId}$`))
  await expect(nav.getByRole('link', { name: 'All architectures' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Activity' })).toBeVisible() // owner
})

test('org dashboards: overview, architectures, cost, security', async ({ page, request }) => {
  const s = await seedArchitecture(request, 'dash2')
  await page.setViewportSize({ width: 1440, height: 900 })
  await openStudio(page, s.session, s.arcId)
  const nav = page.getByRole('navigation', { name: 'Main' })
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await expect(page.getByText('1 projects · 0 versions this week')).toBeVisible()

  await nav.getByRole('link', { name: 'All architectures' }).click()
  const row = page.getByRole('row', { name: /^a p/ })
  await expect(row).toBeVisible()
  await expect(row).toContainText('Not scanned')

  await nav.getByRole('link', { name: 'Cost' }).click()
  await expect(page.getByRole('heading', { name: 'Cost' })).toBeVisible()
  await expect(page.getByText('No estimates yet')).toBeVisible()
  await expect(page.getByTestId('unpriced')).toContainText(
    /Not scanned|No prices for region/, // depends on whether the backend has prices for the region
  )

  await nav.getByRole('link', { name: 'Security' }).click()
  await expect(page.getByText('Nothing scanned yet')).toBeVisible()
  await expect(page.getByText('1 never scanned')).toBeVisible()
})

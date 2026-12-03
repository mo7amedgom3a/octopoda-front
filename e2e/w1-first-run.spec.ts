import { expect, test } from '@playwright/test'

/** W1 · First run → empty architecture (FE-01). */
test('sign in, create a project and an architecture, land on the studio', async ({ page }) => {
  const suffix = Date.now().toString(36)
  await page.goto('/')

  await page.getByLabel('Email').fill(`w1-${suffix}@octopoda.local`)
  await page.getByLabel('Organization').fill(`w1-${suffix}`)
  await page.getByRole('button', { name: 'Sign in' }).click()

  // A new org lands on the Overview, which points at Projects.
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await expect(page.getByText('Create your first project')).toBeVisible()
  await page.getByRole('link', { name: 'Go to projects' }).click()
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible()
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.getByLabel('Name').fill('Orders platform')
  await page.getByRole('button', { name: 'Create project' }).click()

  await expect(page.getByRole('heading', { name: 'Orders platform' })).toBeVisible()
  await page.getByRole('button', { name: 'New architecture' }).first().click()
  await page.getByLabel('Name').fill('Orders')
  await page.getByRole('button', { name: 'Create architecture' }).click()

  await expect(page).toHaveURL(/\/architectures\/arc_/)
})

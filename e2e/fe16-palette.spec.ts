/**
 * FE-16: the ⌘K palette jumps to components (selects and centers on the canvas, even from another
 * page), opens pages, runs canvas actions and switches the theme.
 */
import { readFileSync } from 'node:fs'

import { expect, type Page, test } from '@playwright/test'

import { importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

async function palette(page: Page, query: string) {
  // The last palette's close animation still covers the page with its overlay.
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByTestId('command-palette-open').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('combobox').fill(query)
  return dialog
}

test('FE-16: the command palette jumps and acts', async ({ browser, request }) => {
  test.setTimeout(120_000)
  const s = await seedArchitecture(request, 'fe16')
  await importPlan(request, s, PLAN)
  const graph = await (
    await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })
  ).json()
  const target = (graph.components as { id: string; name: string; handle: string }[])[0]!

  const page = await (
    await browser.newContext({ viewport: { width: 1400, height: 900 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)

  // A page from the palette.
  let dialog = await palette(page, 'sync health')
  await dialog.getByRole('option', { name: 'Sync health' }).click()
  await expect(page).toHaveURL(new RegExp(`/architectures/${s.arcId}/sync-health`))

  // A component from another page: the palette goes to the canvas and selects it there.
  dialog = await palette(page, target.handle)
  await dialog.getByRole('option').filter({ hasText: target.name }).first().click()
  await expect(page).toHaveURL(new RegExp(`/architectures/${s.arcId}$`))
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __octopoda: { graph: { getState: () => { selection: { focusId: string | null } } } }
            }
          ).__octopoda.graph.getState().selection.focusId,
      ),
    )
    .toBe(target.id)

  // A canvas action.
  dialog = await palette(page, 'tidy')
  await dialog.getByRole('option', { name: 'Tidy up the layout' }).click()
  await expect(page.getByText('Layout tidied')).toBeVisible({ timeout: 15_000 })

  // Preferences; then the keyboard shortcut opens the palette.
  dialog = await palette(page, 'theme dark')
  await dialog.getByRole('option', { name: 'Theme: dark' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
})

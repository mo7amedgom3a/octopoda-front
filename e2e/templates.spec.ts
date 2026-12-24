import { expect, test } from '@playwright/test'

import { graphOf, seedArchitecture } from './helpers'

interface Summary {
  slug: string
  title: string
  componentCount: number
}

/**
 * Templates gallery: browse → detail → "Use template" → the proposal review on the canvas → accept.
 * Needs at least one published template in the local library (`make seed-templates`); the
 * integration fixture `it-vpc-pattern` works too. Skips when the gallery is empty.
 */
test('templates: gallery, detail, use, review, accept', async ({ page, request }) => {
  test.setTimeout(60_000)
  const s = await seedArchitecture(request, 'tpl')
  const listed = await request.get('/v1/templates', { headers: s.headers })
  expect(listed.ok(), await listed.text()).toBe(true)
  const templates = (await listed.json()) as Summary[]
  test.skip(templates.length === 0, 'no published template in the local library')
  const t = templates.find((x) => x.componentCount > 0) ?? templates[0]!
  const detail = (await (
    await request.get(`/v1/templates/${t.slug}`, { headers: s.headers })
  ).json()) as { ops: { op: string; component?: { handle: string } }[] }
  const handle = detail.ops.find((op) => op.op === 'component.add')?.component?.handle

  await page.addInitScript((issued) => {
    localStorage.setItem(
      'octopoda-session',
      JSON.stringify({
        state: {
          token: issued.accessToken,
          email: 'e2e',
          org: issued.organization,
          role: issued.role,
          scopes: issued.scopes,
        },
        version: 2,
      }),
    )
  }, s.session)

  // 1 · Gallery: the sidebar entry, search narrows the cards, a card opens the detail.
  await page.goto('/projects')
  await page.getByRole('link', { name: 'Templates' }).click()
  await expect(page.getByRole('heading', { name: 'Templates', level: 1 })).toBeVisible()
  await page.getByLabel('Search templates').fill('qzxqzx')
  await expect(page.getByText('No template matches')).toBeVisible()
  await page.getByLabel('Search templates').fill('')
  await page.getByRole('link', { name: new RegExp(t.title) }).click()
  await expect(page).toHaveURL(new RegExp(`/templates/${t.slug}$`))

  // 2 · Detail: stats, components tree, sources.
  await expect(page.getByRole('heading', { name: t.title, level: 1 })).toBeVisible()
  await page.getByRole('tab', { name: 'Components' }).click()
  if (handle) await expect(page.getByLabel('Components').getByText(handle).first()).toBeVisible()
  await page.getByRole('tab', { name: 'Sources' }).click()
  await expect(page.getByRole('tabpanel').getByRole('link').first()).toBeVisible()

  // 3 · Use: a new architecture in the seeded project, then the proposal review on its canvas.
  await page.getByRole('button', { name: 'Use template' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Architecture name').fill('From template')
  await dialog.getByRole('button', { name: 'Create and review' }).click()
  await expect(page).toHaveURL(/\/architectures\/[^/?]+\?proposal=prp_/)
  const review = page.getByTestId('proposal-detail')
  await expect(review.getByRole('heading', { name: `Template: ${t.title}` })).toBeVisible()

  // 4 · Accept: people decide, then the components are on the canvas.
  await review.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByText(`Accepted “Template: ${t.title}”`)).toBeVisible()
  await expect(page.getByTestId('review-bar')).toHaveCount(0)
  if (handle)
    await expect
      .poll(async () => Object.values((await graphOf(page)).components).map((c) => c.name))
      .toContain(handle)
})

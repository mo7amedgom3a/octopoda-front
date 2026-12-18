/**
 * Agent-written Terraform, end to end: the Terraform author (A11) writes the module and proves it in
 * the sandbox; a person reviews the diff against the static render, approves it, and the Terraform
 * page then serves the agent's code. An edit becomes a new draft that is re-verified, and its diff
 * against the parent shows only the edited file.
 *
 * Needs the real agent runtime (AGENTS_RUNTIME=langgraph with a model) and the sandbox: the run
 * takes a few minutes.
 */
import { type APIRequestContext, expect, test } from '@playwright/test'

import { openStudio, seedArchitecture } from './helpers'

type Seeded = Awaited<ReturnType<typeof seedArchitecture>>

const AUTHOR_MS = 540_000
const VERIFY_MS = 180_000

async function apply(request: APIRequestContext, s: Seeded, ops: unknown[]) {
  const graph = await (
    await request.get(`/v1/architectures/${s.arcId}/graph`, { headers: s.headers })
  ).json()
  const response = await request.post(`/v1/architectures/${s.arcId}/change-sets`, {
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    data: { baseRevision: graph.revision, source: { component: 'canvas' }, ops },
  })
  expect(response.ok(), await response.text()).toBe(true)
}

test('the agent writes Terraform, a person reviews and approves it', async ({
  browser,
  request,
}) => {
  test.setTimeout(AUTHOR_MS + VERIFY_MS + 120_000)
  const seeded = await seedArchitecture(request, 'tfcode')
  const created = await request.post(`/v1/projects/${seeded.projectId}/architectures`, {
    headers: seeded.headers,
    data: { name: 'tfcode', region: 'us-east-1' },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const s: Seeded = { ...seeded, arcId: ((await created.json()) as { id: string }).id }
  const suffix = Math.random().toString(36).slice(2, 8)
  await apply(request, s, [
    {
      op: 'component.add',
      component: {
        tempId: 'b',
        handle: 'invoices',
        name: 'invoices',
        kind: 'aws_s3_bucket',
        overrides: { bucket: `e2e-invoices-${suffix}` },
      },
    },
    {
      op: 'component.add',
      component: {
        tempId: 'q',
        handle: 'jobs',
        name: 'jobs',
        kind: 'aws_sqs_queue',
        overrides: { name: `e2e-jobs-${suffix}` },
      },
    },
  ])

  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, s.session, s.arcId)
  await page.goto(`/architectures/${s.arcId}/terraform`)

  // 1 · Nothing approved yet: the page serves the static render.
  await expect(page.getByTestId('terraform-code-state')).toHaveText('Static render')

  // 2 · Ask the author to write the module, from the empty state of the sheet.
  await page.getByTestId('terraform-code-open').click()
  await page.getByTestId('code-generate').click()
  const review = page.getByTestId('code-review')
  await expect(review).toBeVisible({ timeout: AUTHOR_MS })
  const validation = review.getByTestId('code-validation')
  await expect(validation).toContainText('Sandbox:', { timeout: VERIFY_MS })
  await expect(validation).toContainText('plan +')
  await expect(validation).toContainText('— passed')

  // 3 · The diff against the static render lists what the agent changed.
  const diff = review.getByTestId('code-diff')
  await expect(diff.locator('li').first()).toBeVisible()
  await diff.locator('li button').first().click()
  await expect(diff.locator('pre')).toBeVisible()

  // 4 · Approve: the badge and the source hint switch to the agent's code.
  await review.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByTestId('terraform-code-state')).toHaveText('Agent code')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByTestId('terraform-code-source')).toContainText('Agent code tfc_')

  // 5 · Edit one file: a new draft, verified in the background, whose diff is that file only.
  await page.getByTestId('terraform-code-open').click()
  await expect(review).toBeVisible()
  await review.getByRole('tab', { name: /Files/ }).click()
  const files = review.getByTestId('code-files')
  await files.getByRole('combobox', { name: 'File' }).click()
  await page.getByRole('option', { name: 'README.md' }).click()
  await files.getByRole('button', { name: 'Edit' }).click()
  // Chromium Monaco reads keys through EditContext, not its textarea: click the text, then type.
  await files.locator('.monaco-editor .view-lines').first().click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('\nEdited in the e2e.\n')
  const save = files.getByRole('button', { name: 'Save as draft' })
  await expect(save).toBeEnabled()
  await save.click()

  await expect(review.locator('text=Edited by a person').first()).toBeVisible()
  await expect(validation).toContainText('— passed', { timeout: VERIFY_MS })
  await review.getByRole('tab', { name: 'Diff' }).click()
  await expect(diff.locator('li')).toHaveCount(1)
  await expect(diff.locator('li').first()).toContainText('README.md')

  // 6 · The live module of the head is the approved code (the API says so too).
  const head = await (
    await request.get(`/v1/architectures/${s.arcId}/terraform`, { headers: s.headers })
  ).json()
  expect(head.source).toBe('code')
  expect(head.codeId).toMatch(/^tfc_/)
})

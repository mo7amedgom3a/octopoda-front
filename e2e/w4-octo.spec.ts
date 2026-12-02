import { readFileSync } from 'node:fs'

import { expect, type Page, test } from '@playwright/test'

import { graphOf, importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

type MonacoWindow = {
  __monaco?: { editor: { getModels: () => { getValue(): string; setValue(v: string): void }[] } }
}

/** The editor's text, or '' while Monaco is still loading (so expect.poll keeps polling). */
const editorText = (page: Page) =>
  page.evaluate(
    () => (window as unknown as MonacoWindow).__monaco?.editor.getModels()[0]?.getValue() ?? '',
  )
const setEditorText = (page: Page, text: string) =>
  page.evaluate(
    (t) => (window as unknown as MonacoWindow).__monaco!.editor.getModels()[0]!.setValue(t),
    text,
  )

test('W4: edit as code', async ({ browser, request }) => {
  // A Terraform import runs on the backend worker; give it room when tests run in parallel.
  test.setTimeout(90_000)
  const seeded = await seedArchitecture(request, 'w4')
  await importPlan(request, seeded, PLAN)
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, seeded.session, `${seeded.arcId}/code`)
  const view = page.getByTestId('code-view')
  const headRevision = async () =>
    (
      await (
        await request.get(`/v1/architectures/${seeded.arcId}/graph`, { headers: seeded.headers })
      ).json()
    ).revision as number
  /** Click Save and wait until the head moved (a toast from an earlier save can still be up). */
  const saveAndWait = async () => {
    const before = await headRevision()
    await view.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(headRevision).toBeGreaterThan(before)
  }

  // 1 · The editor loads the canonical .octo.
  await expect.poll(() => editorText(page)).toContain('lambda orders')
  const canonical = await editorText(page)
  const save = view.getByRole('button', { name: 'Save', exact: true })
  await expect(save).toBeDisabled()

  // 2 · A bad line: the diagnostic underlines it and Save stays off.
  await setEditorText(page, canonical + '\nsqs broken message_retention_seconds=abc\n')
  await expect(view.getByRole('button', { name: /1 problem/ })).toBeVisible()
  await expect(view.locator('.squiggly-error').first()).toBeAttached()
  await expect(save).toBeDisabled()

  // 3 · A good line: no problems, the preview says one added; Save → the canvas shows the queue.
  await setEditorText(page, canonical + '\nsqs orders-dlq message_retention_seconds=1209600\n')
  await expect(view.getByRole('button', { name: /problem/ })).toHaveCount(0)
  await expect(view.getByRole('button', { name: 'Changes to save' })).toHaveAccessibleName(
    'Changes to save',
  )
  await expect(view.getByLabel('1 added, 0 changed, 0 removed')).toBeVisible()
  await saveAndWait()
  await expect(page.getByText('Saved 1 change')).toBeVisible()
  await expect(page.locator('.react-flow__node', { hasText: 'orders-dlq' }).first()).toBeAttached()
  await expect(save).toBeDisabled()
  await expect.poll(() => editorText(page)).toContain('sqs orders-dlq')

  // 4 · A teammate changes something else meanwhile: your edit is merged onto theirs, nothing lost.
  const mine = (await editorText(page)).replace('timeout=30', 'timeout=45')
  await setEditorText(page, mine)
  const g = (await graphOf(page)) as unknown as {
    revision: number
    components: Record<string, { kind: string; handle?: string }>
  }
  const headers = seeded.headers
  const teammate = await request.post(`/v1/architectures/${seeded.arcId}/ui/actions`, {
    headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
    data: {
      baseRevision: g.revision,
      actions: [
        {
          type: 'add',
          kind: 'aws_s3_bucket',
          ref: 'b',
          name: 'teammate-bucket',
          handle: 'teammate-bucket',
        },
      ],
    },
  })
  expect(teammate.ok()).toBe(true)
  await expect(view.getByRole('status')).toContainText('merged')
  await expect.poll(() => editorText(page)).toContain('teammate-bucket')
  expect(await editorText(page)).toContain('timeout=45')
  await expect(save).toBeEnabled()
  await saveAndWait()

  // 5 · Both of you change the same line: Keep mine / Take theirs.
  const fn = Object.entries(
    ((await graphOf(page)) as unknown as { components: Record<string, { kind: string }> })
      .components,
  ).find(([, c]) => c.kind === 'aws_lambda_function')![0]
  await expect.poll(() => editorText(page)).toContain('timeout=45')
  await setEditorText(page, (await editorText(page)).replace('timeout=45', 'timeout=60'))
  const head = (
    await (await request.get(`/v1/architectures/${seeded.arcId}/graph`, { headers })).json()
  ).revision
  const theirs = await request.post(`/v1/architectures/${seeded.arcId}/ui/actions`, {
    headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
    data: {
      baseRevision: head,
      actions: [{ type: 'update', componentId: fn, config: { timeout: 90 } }],
    },
  })
  expect(theirs.ok(), await theirs.text()).toBe(true)
  await expect(page.getByText('You and someone else changed the same lines.')).toBeVisible()
  await page.getByRole('button', { name: 'Keep mine' }).click()
  await expect(save).toBeEnabled()
  await saveAndWait()
  await expect
    .poll(async () => {
      const graph = (await graphOf(page)) as unknown as {
        components: Record<string, { overrides: Record<string, unknown> }>
      }
      return graph.components[fn]!.overrides.timeout
    })
    .toBe(60)

  // 6 · A past version opens read-only.
  await view.getByRole('combobox', { name: 'Version' }).click()
  await page.getByRole('option').nth(1).click()
  await expect(view.getByText('Past version · read only')).toBeVisible()
})

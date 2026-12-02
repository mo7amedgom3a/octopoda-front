import { expect, test } from '@playwright/test'

import { graphOf, inPage, joinOrg, openStudio, seedArchitecture } from './helpers'

interface Result {
  ok: boolean
  reason?: string
  message?: string
  out?: { idMap: Record<string, string>; revision: number }
}

test('FE-02: two tabs stay in sync, gaps refetch, rejections roll back, same-field edits conflict', async ({
  browser,
  request,
}) => {
  const { session, arcId, orgSlug } = await seedArchitecture(request, 'fe02')
  const other = await joinOrg(request, orgSlug, 'b')
  const a = await (await browser.newContext()).newPage()
  const b = await (await browser.newContext()).newPage()
  await openStudio(a, session, arcId)
  await openStudio(b, other, arcId)

  // 1 · A's edit shows up in B in under a second.
  const added = await inPage<Result>(a, 'submitUiActions', [
    { type: 'add', kind: 'aws_lambda_function', ref: 'fn', name: 'orders-fn' },
  ])
  expect(added.ok).toBe(true)
  const fnId = added.out!.idMap.fn!
  const t0 = Date.now()
  await expect
    .poll(async () => (await graphOf(b)).components[fnId]?.name, { timeout: 1000 })
    .toBe('orders-fn')
  console.log(`B saw A's edit after ${Date.now() - t0} ms`)

  // 2 · A forced gap: B pretends it missed a revision; the next patch makes it refetch.
  await b.evaluate(() => {
    const g = (
      window as unknown as {
        __octopoda: {
          graph: { setState: (f: (s: { committed: { revision: number } }) => void) => void }
        }
      }
    ).__octopoda.graph
    g.setState((s) => {
      s.committed.revision -= 1
    })
  })
  const renamed = await inPage<Result>(a, 'submitUiActions', [
    { type: 'update', componentId: fnId, name: 'orders-handler' },
  ])
  expect(renamed.ok).toBe(true)
  await expect.poll(async () => (await graphOf(b)).components[fnId]?.name).toBe('orders-handler')
  expect((await graphOf(b)).revision).toBe(renamed.out!.revision)

  // 3 · A rejected action rolls back with the server's message.
  const before = Object.keys((await graphOf(a)).components).length
  const bad = await inPage<Result>(
    a,
    'submitUiActions',
    [{ type: 'add', kind: 'aws_bogus', ref: 'x' }],
    { quiet: true },
  )
  expect(bad).toMatchObject({ ok: false, reason: 'invalid' })
  expect(bad.message).toContain('Unknown kind')
  expect(
    await a.evaluate(
      () =>
        (
          window as unknown as { __octopoda: { graph: { getState: () => { pending: unknown[] } } } }
        ).__octopoda.graph.getState().pending.length,
    ),
  ).toBe(0)
  expect(Object.keys((await graphOf(a)).components)).toHaveLength(before)

  // 4 · W12: both edit memory_size from the same base. Hold B's view at the old head so its
  //     submit is stale, then A commits first; B gets the conflict banner and keeps its value.
  await b.route('**/v1/architectures/*/ui/actions', async (route) => {
    await new Promise((r) => setTimeout(r, 600))
    await route.continue()
  })
  const bEdit = inPage<Result>(
    b,
    'submitUiActions',
    [{ type: 'update', componentId: fnId, config: { memory_size: 2048 } }],
    { quiet: true },
  )
  await new Promise((r) => setTimeout(r, 100))
  const aEdit = await inPage<Result>(a, 'submitUiActions', [
    { type: 'update', componentId: fnId, config: { memory_size: 512 } },
  ])
  expect(aEdit.ok).toBe(true)
  expect(await bEdit).toMatchObject({ ok: false, reason: 'conflict' })
  await expect(b.getByRole('alert').filter({ hasText: 'Someone changed this' })).toBeVisible()
  await expect(b.getByRole('alert')).toContainText('memory_size')
  await b.unroute('**/v1/architectures/*/ui/actions')
  await b.getByRole('button', { name: 'Keep mine' }).click()
  await expect
    .poll(async () => (await graphOf(a)).components[fnId]?.overrides.memory_size)
    .toBe(2048)
  await expect(b.getByRole('alert').filter({ hasText: 'Someone changed this' })).toHaveCount(0)
})

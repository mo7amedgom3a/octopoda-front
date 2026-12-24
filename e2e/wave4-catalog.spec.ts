import { expect, test } from '@playwright/test'

import { graphOf, openStudio, seedArchitecture } from './helpers'

test('catalog Wave 4 edge kinds appear and a WAF web ACL can be placed', async ({
  browser,
  request,
}) => {
  const { session, arcId } = await seedArchitecture(request, 'wave4')
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)

  await expect(page.getByRole('button', { name: 'Add WAF web ACL' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Network ACL' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Transit Gateway' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Global Accelerator' })).toBeVisible()

  await page.getByRole('button', { name: 'Add WAF web ACL' }).dblclick()
  await expect
    .poll(async () => {
      const graph = await graphOf(page)
      return Object.values(graph.components as Record<string, { kind?: string }>).filter(
        (component) => component.kind === 'aws_wafv2_web_acl',
      ).length
    })
    .toBe(1)

  const graph = await graphOf(page)
  const id = Object.entries(graph.components as Record<string, { kind?: string }>).find(
    ([, component]) => component.kind === 'aws_wafv2_web_acl',
  )?.[0]
  await expect(page.locator(`.react-flow__node[data-id="${id}"]`)).toBeVisible()

  await page.locator(`.react-flow__node[data-id="${id}"]`).click()
  await expect(page.getByText('Default action')).toBeVisible()
  await expect(page.getByText('Visibility configuration')).toBeVisible()
})

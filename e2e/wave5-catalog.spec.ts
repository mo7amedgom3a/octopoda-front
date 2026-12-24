import { expect, test } from '@playwright/test'

import { graphOf, openStudio, seedArchitecture } from './helpers'

test('catalog Wave 5 governance kinds appear and a dashboard can be placed', async ({
  browser,
  request,
}) => {
  const { session, arcId } = await seedArchitecture(request, 'wave5')
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)

  await expect(page.getByRole('button', { name: 'Add Cognito user pool' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add SSM Parameter Store parameter' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add CloudWatch dashboard' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add CloudTrail trail' })).toBeVisible()

  await page.getByRole('button', { name: 'Add CloudWatch dashboard' }).dblclick()
  await expect
    .poll(async () => {
      const graph = await graphOf(page)
      return Object.values(graph.components as Record<string, { kind?: string }>).filter(
        (component) => component.kind === 'aws_cloudwatch_dashboard',
      ).length
    })
    .toBe(1)

  const graph = await graphOf(page)
  const id = Object.entries(graph.components as Record<string, { kind?: string }>).find(
    ([, component]) => component.kind === 'aws_cloudwatch_dashboard',
  )?.[0]
  await expect(page.locator(`.react-flow__node[data-id="${id}"]`)).toBeVisible()

  await page.locator(`.react-flow__node[data-id="${id}"]`).click()
  await expect(page.getByText('Dashboard name')).toBeVisible()
  await expect(page.getByText('Dashboard body')).toBeVisible()
})

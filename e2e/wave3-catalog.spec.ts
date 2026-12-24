import { expect, test } from '@playwright/test'

import { graphOf, openStudio, seedArchitecture } from './helpers'

test('catalog Wave 3 integration kinds appear and a Kinesis stream can be placed', async ({
  browser,
  request,
}) => {
  const { session, arcId } = await seedArchitecture(request, 'wave3')
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)

  await expect(
    page.getByRole('button', { name: 'Add Kinesis data stream' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Add Amazon MQ broker' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Add API Gateway REST API' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Add Kinesis data stream' }).dblclick()
  await expect
    .poll(async () => {
      const graph = await graphOf(page)
      return Object.values(graph.components as Record<string, { kind?: string }>).filter(
        (component) => component.kind === 'aws_kinesis_stream',
      ).length
    })
    .toBe(1)

  const graph = await graphOf(page)
  const id = Object.entries(graph.components as Record<string, { kind?: string }>).find(
    ([, component]) => component.kind === 'aws_kinesis_stream',
  )?.[0]
  await expect(page.locator(`.react-flow__node[data-id="${id}"]`)).toBeVisible()

  await page.locator(`.react-flow__node[data-id="${id}"]`).click()
  await expect(page.getByText('Retention (hours)')).toBeVisible()
  await expect(page.getByText('Encryption')).toBeVisible()
})

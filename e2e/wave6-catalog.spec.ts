import { expect, test } from '@playwright/test'

import { graphOf, openStudio, seedArchitecture } from './helpers'

test('catalog Wave 6 AI/ML kinds appear and an OpenSearch Serverless collection can be placed', async ({
  browser,
  request,
}) => {
  const { session, arcId } = await seedArchitecture(request, 'wave6')
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)

  await expect(page.getByRole('heading', { name: 'AI/ML' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible()

  // Primary Wave 6 kinds are in the default palette.
  await expect(page.getByRole('button', { name: 'Add SageMaker model' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add SageMaker endpoint' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add SageMaker domain' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add SageMaker notebook instance' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add OpenSearch Serverless collection' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Amazon Kendra index' })).toBeVisible()

  // Helper-tagged kinds are reachable through the palette switch.
  await page.getByText('Show helper kinds').click()
  await expect(page.getByRole('button', { name: 'Add SageMaker endpoint configuration' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add OpenSearch Serverless access policy' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add OpenSearch Serverless security policy' })).toBeVisible()

  await page.getByRole('button', { name: 'Add OpenSearch Serverless collection' }).dblclick()
  await expect
    .poll(async () => {
      const graph = await graphOf(page)
      return Object.values(graph.components as Record<string, { kind?: string }>).filter(
        (component) => component.kind === 'aws_opensearchserverless_collection',
      ).length
    })
    .toBe(1)

  const graph = await graphOf(page)
  const id = Object.entries(graph.components as Record<string, { kind?: string }>)
    .find(([, component]) => component.kind === 'aws_opensearchserverless_collection')?.[0]
  await expect(page.locator(`.react-flow__node[data-id="${id}"]`)).toBeVisible()
  await page.locator(`.react-flow__node[data-id="${id}"]`).click()
  await expect(page.getByText('Collection name')).toBeVisible()
  await expect(page.getByText('Collection type')).toBeVisible()
})

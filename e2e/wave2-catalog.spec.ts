import { expect, test } from '@playwright/test'

import { graphOf, openStudio, seedArchitecture } from './helpers'

test('catalog Wave 2 kinds appear in the palette and can be placed', async ({ browser, request }) => {
  const { session, arcId } = await seedArchitecture(request, 'wave2')
  const page = await (
    await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  ).newPage()
  await openStudio(page, session, arcId)

  // The new taxonomy groups are visible and populated before any interaction.
  await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'AI/ML' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Add ElastiCache replication group' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add OpenSearch domain' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add AWS Backup vault' })).toBeVisible()

  // Click-to-add is the keyboard-friendly palette path: place an EFS file system.
  await page.getByRole('button', { name: 'Add EFS file system' }).dblclick()
  await expect
    .poll(async () => {
      const graph = await graphOf(page)
      return Object.values(graph.components as Record<string, { kind?: string }>).filter(
        (component) => component.kind === 'aws_efs_file_system',
      ).length
    })
    .toBe(1)

  const graph = await graphOf(page)
  const id = Object.entries(graph.components as Record<string, { kind?: string }>)
    .find(([, component]) => component.kind === 'aws_efs_file_system')?.[0]
  await expect(page.locator(`.react-flow__node[data-id="${id}"]`)).toBeVisible()

  // The inspector is catalog-driven: the curated field labels are present.
  await page.locator(`.react-flow__node[data-id="${id}"]`).click()
  await expect(page.getByText('Creation token')).toBeVisible()
  await expect(page.getByText('Performance mode')).toBeVisible()
})

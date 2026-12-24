import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { OwnCodeDialog } from '@/features/git'
import { submitUiActions } from '@/services/changeset.service'
import {
  confirmOwnCode,
  editedByActions,
  editedByOps,
  ownCodeOf,
  useOwnCode,
} from '@/services/own-code'
import type { ComponentOut, RepositoryOut } from '@/shared/api/sdk'
import { type UiAction, useGraphStore } from '@/stores/graph'

import { server } from './msw'

const component = (id: string, root?: string) =>
  ({
    id,
    handle: id,
    name: id,
    kind: 'aws_sqs_queue',
    overrides: {},
    tags: {},
    sourceRefs: root === undefined ? [] : [{ type: 'terraform', address: `aws_sqs.${id}`, root }],
  }) as unknown as ComponentOut

const update = (componentId: string) =>
  ({ type: 'update', componentId, set: { delay_seconds: 1 } }) as never

const BINDING: RepositoryOut = {
  provider: 'mock',
  fullName: 'octopoda-examples/orders-infra',
  branch: 'main',
  rootPath: 'infra',
  rootPaths: ['infra'],
  branches: ['main'],
  installation: null,
  architectureId: 'arc_1',
  connectedAt: '2026-12-04T10:00:00Z',
  managedPath: 'infra/octopoda',
  autoPush: true,
  autoApply: true,
  syncBranch: 'octopoda/sync/arc1',
}

let writes = 0

beforeEach(() => {
  writes = 0
  useOwnCode.setState({ managedRoot: 'infra/octopoda', confirmed: new Set(), request: null })
  useGraphStore.getState().open(`arc_${Math.random()}`)
  useGraphStore.setState({ arcId: 'arc_1' })
  useGraphStore.getState().setLoaded({
    architectureId: 'arc_1',
    revision: 1,
    components: [component('hand', 'infra'), component('ours', 'infra/octopoda'), component('new')],
    connections: [],
  })
  server.use(
    http.get('*/v1/architectures/arc_1/git/repository', () => HttpResponse.json(BINDING)),
    http.post('*/v1/architectures/arc_1/ui/actions', () => {
      writes += 1
      return HttpResponse.json({ error: { code: 'X', message: 'stop here' } }, { status: 500 })
    }),
  )
})

describe('own Terraform', () => {
  it('is any Terraform root but the managed folder, and only while a repository is bound', () => {
    expect(ownCodeOf(component('a', 'infra'), 'infra/octopoda')?.root).toBe('infra')
    expect(ownCodeOf(component('a', '/infra/octopoda/'), 'infra/octopoda')).toBeNull()
    expect(ownCodeOf(component('a'), 'infra/octopoda')).toBeNull()
    expect(ownCodeOf(component('a', 'infra'), null)).toBeNull()
  })

  it('reads the edited components from compiled .octo changes', () => {
    expect(
      editedByOps([
        { op: 'component.update', targetId: 'cmp_a' },
        { op: 'component.add', component: {} },
        { op: 'edge.update', targetId: 'edg_1' },
      ]),
    ).toEqual(['cmp_a'])
  })

  it('includes what is inside a deleted container', () => {
    const inside = { ...component('child', 'infra'), parentId: 'ours' } as ComponentOut
    const all = { ours: component('ours', 'infra/octopoda'), child: inside }
    const remove = (withChildren: boolean) =>
      [{ type: 'remove', componentId: 'ours', withChildren }] as UiAction[]
    expect(editedByActions(remove(true), all)).toEqual(['ours', 'child'])
    expect(editedByActions(remove(false), all)).toEqual(['ours'])
  })

  it('does not ask about components Octopoda manages', async () => {
    await expect(confirmOwnCode(['ours', 'new'])).resolves.toBe(true)
  })

  it('asks before an edit, writes nothing on cancel, and asks once per component', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <OwnCodeDialog arcId="arc_1" />
      </QueryClientProvider>,
    )
    await waitFor(() => expect(useOwnCode.getState().managedRoot).toBe('infra/octopoda'))

    const first = submitUiActions([update('hand')], { quiet: true })
    expect(await screen.findByText('hand is defined in your repository')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await expect(first).resolves.toMatchObject({ ok: false, reason: 'cancelled' })
    expect(writes).toBe(0)

    const second = submitUiActions([update('hand')], { quiet: true })
    await userEvent.click(await screen.findByRole('button', { name: 'Change it here' }))
    await second
    expect(writes).toBe(1)

    await submitUiActions([update('hand')], { quiet: true })
    expect(writes).toBe(2)
  })
})

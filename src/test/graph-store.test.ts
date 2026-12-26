import { http, HttpResponse } from 'msw'

import { redo, reloadGraph, submitUiActions, undo } from '@/services/changeset.service'
import type { ComponentOut, GraphOut } from '@/shared/api/sdk'
import {
  applyOps,
  inverseActions,
  overlappingPaths,
  predictOps,
  selectDisplayGraph,
  setPointer,
  toGraphData,
  useGraphStore,
} from '@/stores/graph'
import { useSession } from '@/stores/session.store'

import { server } from './msw'

const cmp = (id: string, extra: Partial<ComponentOut> = {}): ComponentOut => ({
  id,
  handle: id,
  name: id,
  kind: 'aws_lambda_function',
  canonicalKind: null,
  category: null,
  parentId: null,
  ownedById: null,
  overrides: {},
  tags: {},
  ownership: null,
  sourceRefs: [],
  lifecycle: 'active',
  revision: null,
  createdRevision: 1,
  updatedRevision: 1,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  ...extra,
})

const graphOut = (revision: number, components: ComponentOut[] = []): GraphOut => ({
  architectureId: 'arc_1',
  revision,
  components,
  connections: [],
})

describe('ops', () => {
  it('applies patch ops with JSON pointers, including escaped keys', () => {
    const g = toGraphData(graphOut(1, [cmp('cmp_a')]))
    applyOps(
      g,
      [
        { op: 'component.update', targetId: 'cmp_a', path: '/overrides/memory_size', value: 1024 },
        { op: 'component.update', targetId: 'cmp_a', path: '/tags/team~1name', value: 'orders' },
        { op: 'component.add', component: { id: 'cmp_b', handle: 'b', kind: 'aws_sqs_queue' } },
        {
          op: 'edge.add',
          edge: { id: 'edg_1', fromId: 'cmp_b', toId: 'cmp_a', intent: 'triggers' },
        },
      ],
      2,
    )
    expect(g.revision).toBe(2)
    expect(g.components.cmp_a!.overrides).toEqual({ memory_size: 1024 })
    expect(g.components.cmp_a!.tags).toEqual({ 'team/name': 'orders' })
    applyOps(g, [{ op: 'component.remove', targetId: 'cmp_b', cascade: 'edges' }], 3)
    expect(g.connections).toEqual({})
  })

  it('throws on an op that targets something unknown (drift)', () => {
    const g = toGraphData(graphOut(1))
    expect(() =>
      applyOps(g, [{ op: 'component.update', targetId: 'nope', path: '/name', value: 'x' }], 2),
    ).toThrow()
  })

  it('finds the fields someone else changed under an edit', () => {
    const before = toGraphData(
      graphOut(1, [cmp('cmp_a', { name: 'fn', overrides: { memory_size: 128, timeout: 3 } })]),
    )
    const after = toGraphData(
      graphOut(2, [cmp('cmp_a', { name: 'fn', overrides: { memory_size: 512, timeout: 3 } })]),
    )
    const edit = (key: string) => [
      { type: 'update' as const, componentId: 'cmp_a', config: { [key]: 1 } },
    ]
    expect(overlappingPaths(edit('memory_size'), before, after)).toEqual(['fn · memory_size'])
    expect(overlappingPaths(edit('timeout'), before, after)).toEqual([])
  })

  it('unsets a pointer', () => {
    const o: Record<string, unknown> = { overrides: { a: 1 } }
    setPointer(o, '/overrides/a', null, true)
    expect(o).toEqual({ overrides: {} })
  })

  it('predicts actions and computes their inverse', () => {
    const before = toGraphData(
      graphOut(1, [cmp('cmp_a', { overrides: { memory_size: 128 } }), cmp('cmp_vpc')]),
    )
    const actions = [
      { type: 'add' as const, kind: 'aws_sqs_queue', ref: 'q', name: 'orders', config: {} },
      { type: 'update' as const, componentId: 'cmp_a', config: { memory_size: 1024 } },
      { type: 'move' as const, componentId: 'cmp_a', parentId: 'cmp_vpc' },
    ]
    const predicted = predictOps(actions, before)
    expect(predicted.map((o) => o.op)).toEqual([
      'component.add',
      'component.update',
      'component.reparent',
    ])
    expect(inverseActions(actions, before, { q: 'cmp_q' })).toEqual([
      { type: 'move', componentId: 'cmp_a', parentId: null },
      {
        type: 'update',
        componentId: 'cmp_a',
        config: { memory_size: 128 },
        name: null,
        handle: null,
      },
      { type: 'remove', componentId: 'cmp_q', withChildren: true },
    ])
    expect(
      inverseActions([{ type: 'remove', componentId: 'cmp_a', withChildren: false }], before, {}),
    ).toBeNull()
  })
})

describe('graph store', () => {
  beforeEach(() => {
    useGraphStore.getState().open(`arc_${Math.random()}`)
    useGraphStore.setState({ arcId: 'arc_1' })
  })

  it('applies head+1, ignores old revisions, reports gaps and drift', () => {
    const s = useGraphStore.getState()
    s.setLoaded(graphOut(5, [cmp('cmp_a')]))
    expect(s.applyPatch(5, [])).toBe('ignored')
    expect(s.applyPatch(7, [])).toBe('gap')
    expect(
      s.applyPatch(6, [{ op: 'component.update', targetId: 'cmp_a', path: '/name', value: 'A' }]),
    ).toBe('applied')
    expect(useGraphStore.getState().committed!.components.cmp_a!.name).toBe('A')
    expect(s.applyPatch(7, [{ op: 'component.remove', targetId: 'ghost' }])).toBe('gap')
    expect(useGraphStore.getState().committed!.revision).toBe(6)
  })

  it('buffers patches that arrive while loading and replays them', () => {
    const s = useGraphStore.getState()
    s.startLoading()
    expect(
      s.applyPatch(4, [
        { op: 'component.add', component: { id: 'cmp_n', handle: 'n', kind: 'k' } },
      ]),
    ).toBe('buffered')
    s.setLoaded(graphOut(3))
    expect(useGraphStore.getState().committed!.revision).toBe(4)
    expect(useGraphStore.getState().committed!.components.cmp_n).toBeDefined()
  })

  it('draws pending entries until the graph reaches their revision, then remaps selection', () => {
    const s = useGraphStore.getState()
    s.setLoaded(graphOut(1))
    s.addPending({
      id: 'p1',
      actions: [],
      predicted: [
        { op: 'component.add', component: { id: 'ref_q', handle: 'q', kind: 'aws_sqs_queue' } },
      ],
      awaitRevision: null,
      idMap: {},
    })
    s.select(['ref_q'])
    expect(selectDisplayGraph(useGraphStore.getState())!.components.ref_q).toBeDefined()
    s.confirmPending('p1', 2, { ref_q: 'cmp_q' })
    expect(useGraphStore.getState().pending).toHaveLength(1)
    s.applyPatch(2, [
      { op: 'component.add', component: { id: 'cmp_q', handle: 'q', kind: 'aws_sqs_queue' } },
    ])
    const after = useGraphStore.getState()
    expect(after.pending).toHaveLength(0)
    expect(after.selection.ids).toEqual(['cmp_q'])
    expect(selectDisplayGraph(after)!.components.ref_q).toBeUndefined()
  })
})

describe('submitUiActions', () => {
  beforeEach(() => {
    useSession.setState({ token: 't' })
    useGraphStore.getState().open(`arc_${Math.random()}`)
    useGraphStore.setState({ arcId: 'arc_1' })
    useGraphStore
      .getState()
      .setLoaded(graphOut(1, [cmp('cmp_a', { overrides: { memory_size: 128 } })]))
  })

  it('rolls back and returns the issues on 400', async () => {
    server.use(
      http.post('*/v1/architectures/arc_1/ui/actions', () =>
        HttpResponse.json(
          {
            applied: false,
            dryRun: false,
            baseRevision: 1,
            revision: 1,
            changeSetId: null,
            idMap: {},
            ops: [],
            issues: [
              {
                code: 'OCTO_WH_400_INVALID_OP',
                message: 'expects function_name (warning)',
                blocking: false,
              },
              {
                code: 'OCTO_UI_400_INTENT_REQUIRED',
                message: 'Choose the connection intent',
                actionIndex: 0,
                fix: { choices: ['triggers', 'invokes'] },
              },
            ],
            layoutRevision: null,
            placed: [],
            errorCode: 'OCTO_UI_400_ACTIONS',
            message: 'The actions are invalid',
          },
          { status: 400 },
        ),
      ),
    )
    const result = await submitUiActions(
      [{ type: 'connect', fromId: 'cmp_a', toId: 'cmp_a', ref: 'e' }],
      { quiet: true },
    )
    expect(result.ok).toBe(false)
    if (!result.ok && result.reason === 'invalid') {
      expect(result.issues[1]!.fix?.choices).toEqual(['triggers', 'invokes'])
      // The message leads with the blocking issue, not the warning.
      expect(result.message).toBe('Choose the connection intent')
    } else throw new Error(`unexpected ${JSON.stringify(result)}`)
    expect(useGraphStore.getState().pending).toHaveLength(0)
  })

  it('re-applies once on a stale revision, with a fresh base and key', async () => {
    const calls: { base: number; key: string | null }[] = []
    server.use(
      http.post('*/v1/architectures/arc_1/ui/actions', async ({ request }) => {
        const body = (await request.json()) as { baseRevision: number }
        calls.push({ base: body.baseRevision, key: request.headers.get('Idempotency-Key') })
        if (calls.length === 1) {
          return HttpResponse.json(
            {
              applied: false,
              dryRun: false,
              baseRevision: 1,
              revision: 2,
              changeSetId: 'chs_1',
              idMap: {},
              ops: [],
              issues: [],
              layoutRevision: null,
              placed: [],
              errorCode: 'OCTO_WH_409_STALE_REVISION',
              message: 'stale',
            },
            { status: 409 },
          )
        }
        return HttpResponse.json({
          applied: true,
          dryRun: false,
          baseRevision: 2,
          revision: 3,
          changeSetId: 'chs_2',
          idMap: {},
          ops: [],
          issues: [],
          layoutRevision: null,
          placed: [],
          errorCode: null,
          message: null,
        })
      }),
      http.get('*/v1/architectures/arc_1/graph', () =>
        // Someone else changed a different field: no overlap, so the edit re-applies silently.
        HttpResponse.json(
          graphOut(2, [cmp('cmp_a', { overrides: { memory_size: 128, timeout: 9 } })]),
        ),
      ),
    )
    const result = await submitUiActions([
      { type: 'update', componentId: 'cmp_a', config: { memory_size: 1024 } },
    ])
    expect(result.ok).toBe(true)
    expect(calls.map((c) => c.base)).toEqual([1, 2])
    expect(calls[0]!.key).not.toBe(calls[1]!.key)
    // Undo restores the value seen before the edit.
    expect(useGraphStore.getState().undoStack.at(-1)!.inverse).toEqual([
      {
        type: 'update',
        componentId: 'cmp_a',
        config: { memory_size: 128 },
        name: null,
        handle: null,
      },
    ])
  })

  it('asks before overwriting a field someone else changed (stale + overlap)', async () => {
    let posts = 0
    server.use(
      http.post('*/v1/architectures/arc_1/ui/actions', () => {
        posts++
        return HttpResponse.json(
          {
            applied: false,
            dryRun: false,
            baseRevision: 1,
            revision: 2,
            changeSetId: 'cs_1',
            idMap: {},
            ops: [],
            issues: [],
            layoutRevision: null,
            placed: [],
            errorCode: 'OCTO_WH_409_STALE_REVISION',
            message: 'stale',
          },
          { status: 409 },
        )
      }),
      http.get('*/v1/architectures/arc_1/graph', () =>
        HttpResponse.json(graphOut(2, [cmp('cmp_a', { overrides: { memory_size: 2048 } })])),
      ),
    )
    const result = await submitUiActions(
      [{ type: 'update', componentId: 'cmp_a', config: { memory_size: 1024 } }],
      { quiet: true },
    )
    expect(result).toMatchObject({ ok: false, reason: 'conflict', changeSetId: null })
    expect(posts).toBe(1)
    expect(useGraphStore.getState().conflict).toMatchObject({
      kind: 'stale',
      paths: ['cmp_a · memory_size'],
    })
    expect(useGraphStore.getState().pending).toHaveLength(0)
  })

  it('opens the conflict banner on a field conflict', async () => {
    server.use(
      http.post('*/v1/architectures/arc_1/ui/actions', () =>
        HttpResponse.json(
          {
            applied: false,
            dryRun: false,
            baseRevision: 1,
            revision: 1,
            changeSetId: 'chs_9',
            idMap: {},
            ops: [],
            issues: [],
            layoutRevision: null,
            placed: [],
            errorCode: 'OCTO_WH_409_CONFLICT',
            message: 'Someone changed memory_size',
          },
          { status: 409 },
        ),
      ),
      http.get('*/v1/change-sets/chs_9', () =>
        HttpResponse.json({
          id: 'chs_9',
          orgId: 'org_1',
          projectId: 'prj_1',
          architectureId: 'arc_1',
          baseRevision: 1,
          appliedRevision: null,
          origin: 'canvas',
          actor: { type: 'user', id: 'usr_1' },
          source: { component: 'canvas' },
          ops: [],
          status: 'conflicted',
          validation: null,
          conflictPaths: ['/overrides/memory_size'],
          rejectionReason: null,
          supersededBy: null,
          createdAt: '2026-12-01T00:00:00Z',
          validatedAt: null,
          appliedAt: null,
        }),
      ),
      http.get('*/v1/architectures/arc_1/graph', () =>
        HttpResponse.json(graphOut(1, [cmp('cmp_a')])),
      ),
    )
    const result = await submitUiActions(
      [{ type: 'update', componentId: 'cmp_a', config: { memory_size: 1 } }],
      { quiet: true },
    )
    expect(result).toMatchObject({ ok: false, reason: 'conflict', changeSetId: 'chs_9' })
    await vi.waitFor(() =>
      expect(useGraphStore.getState().conflict?.paths).toEqual(['/overrides/memory_size']),
    )
  })

  it('undo submits the inverse without recording another undo', async () => {
    let body: unknown
    server.use(
      http.post('*/v1/architectures/arc_1/ui/actions', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({
          applied: true,
          dryRun: false,
          baseRevision: 1,
          revision: 2,
          changeSetId: 'c',
          idMap: {},
          ops: [],
          issues: [],
          layoutRevision: null,
          placed: [],
          errorCode: null,
          message: null,
        })
      }),
      http.get('*/v1/architectures/arc_1/graph', () =>
        HttpResponse.json(graphOut(2, [cmp('cmp_a')])),
      ),
    )
    useGraphStore.getState().pushUndo({
      label: 'Move',
      inverse: [{ type: 'move', componentId: 'cmp_a', parentId: null }],
    })
    expect(await undo()).toBe(true)
    expect((body as { actions: unknown[] }).actions).toEqual([
      { type: 'move', componentId: 'cmp_a', parentId: null },
    ])
    expect(useGraphStore.getState().undoStack).toHaveLength(0)
    await reloadGraph()
  })
  it('redoes an added component under its new id, and later steps follow it', async () => {
    const sent: unknown[][] = []
    let revision = 1
    let id = 0
    let components: ComponentOut[] = []
    server.use(
      http.post('*/v1/architectures/arc_1/ui/actions', async ({ request }) => {
        const { actions } = (await request.json()) as { actions: { type: string }[] }
        sent.push(actions)
        const type = actions[0]!.type
        const idMap: Record<string, string> = type === 'add' ? { q: `cmp_new${++id}` } : {}
        if (type === 'add') components = [cmp(idMap.q!, { overrides: { size: 1 } })]
        if (type === 'remove') components = []
        revision += 1
        return HttpResponse.json({
          applied: true,
          dryRun: false,
          baseRevision: revision - 1,
          revision,
          changeSetId: `chs_${revision}`,
          idMap,
          ops: [],
          issues: [],
          layoutRevision: null,
          placed: [],
          errorCode: null,
          message: null,
        })
      }),
      http.get('*/v1/architectures/arc_1/graph', () =>
        HttpResponse.json(graphOut(revision, components)),
      ),
    )
    await submitUiActions([{ type: 'add', kind: 'aws_sqs_queue', ref: 'q' }])
    await reloadGraph()
    await submitUiActions([{ type: 'update', componentId: 'cmp_new1', config: { size: 2 } }])
    await reloadGraph()
    for (const step of [undo, undo, redo, redo]) {
      expect(await step()).toBe(true)
      await reloadGraph()
    }
    expect(sent.at(-1)).toMatchObject([
      { type: 'update', componentId: 'cmp_new2', config: { size: 2 } },
    ])
    // A new edit forgets what was undone.
    await undo()
    await reloadGraph()
    await submitUiActions([{ type: 'update', componentId: 'cmp_new2', config: { size: 9 } }])
    expect(await redo()).toBe(false)
  })
})

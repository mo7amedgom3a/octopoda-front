import type { APIRequestContext, Page } from '@playwright/test'

/** What `POST /v1/auth/dev-token` returns (the fields the tests use). */
export interface Issued {
  accessToken: string
  organization: unknown
  role: string
  scopes: string[]
}

/** Fresh org + project + architecture through the API (via the dev proxy). */
export async function seedArchitecture(
  request: APIRequestContext,
  tag: string,
  named: { project: string; architecture: string; region?: string } = {
    project: 'p',
    architecture: 'a',
  },
) {
  // Random too: parallel copies of one test (`--repeat-each`) can start in the same millisecond.
  const suffix = `${tag}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const ok = async <T>(
    what: string,
    res: Awaited<ReturnType<APIRequestContext['post']>>,
  ): Promise<T> => {
    if (!res.ok()) throw new Error(`seed ${what} ${res.status()}: ${await res.text()}`)
    return (await res.json()) as T
  }
  const issued = await ok<Issued>(
    'token',
    await request.post('/v1/auth/dev-token', {
      data: { email: `${suffix}@octopoda.local`, orgSlug: suffix },
    }),
  )
  const headers = { Authorization: `Bearer ${issued.accessToken}` }
  const project = await ok<{ id: string }>(
    'project',
    await request.post(`/v1/orgs/${suffix}/projects`, {
      data: { name: named.project },
      headers,
    }),
  )
  const arc = await ok<{ id: string }>(
    'architecture',
    await request.post(`/v1/projects/${project.id}/architectures`, {
      data: { name: named.architecture, region: named.region },
      headers,
    }),
  )
  return {
    session: issued,
    arcId: arc.id,
    projectId: project.id,
    orgSlug: suffix,
    headers,
  }
}

/** Second person in the same org (another dev token). */
export async function joinOrg(
  request: APIRequestContext,
  orgSlug: string,
  who: string,
  role: 'owner' | 'viewer' = 'owner',
): Promise<Issued> {
  const res = await request.post('/v1/auth/dev-token', {
    data: { email: `${who}-${orgSlug}@octopoda.local`, orgSlug, role },
  })
  if (!res.ok()) throw new Error(`join ${res.status()}: ${await res.text()}`)
  return (await res.json()) as Issued
}

/**
 * A real viewer of the seeded org. The server must refuse their edits: hiding buttons in the
 * browser is not the permission check.
 */
export async function joinAsViewer(
  request: APIRequestContext,
  seeded: { orgSlug: string; arcId: string },
): Promise<Issued> {
  const viewer = await joinOrg(request, seeded.orgSlug, 'viewer', 'viewer')
  if (viewer.role !== 'viewer') throw new Error(`expected a viewer token, got ${viewer.role}`)
  const edit = await request.post(`/v1/architectures/${seeded.arcId}/ui/actions`, {
    headers: {
      Authorization: `Bearer ${viewer.accessToken}`,
      'Idempotency-Key': crypto.randomUUID(),
    },
    data: { baseRevision: 0, actions: [{ type: 'add', kind: 'aws_sqs_queue', ref: 'x' }] },
  })
  if (edit.status() !== 403) throw new Error(`a viewer's edit got ${edit.status()}, not 403`)
  return viewer
}

/** Open the studio signed in as `session`, and wait until the graph store is ready. */
export async function openStudio(page: Page, session: Issued, arcId: string) {
  await page.addInitScript((s) => {
    localStorage.setItem(
      'octopoda-session',
      JSON.stringify({
        state: {
          token: s.accessToken,
          email: 'e2e',
          org: s.organization,
          role: s.role,
          scopes: s.scopes,
        },
        version: 2,
      }),
    )
  }, session)
  await page.goto(`/architectures/${arcId}`)
  await page.waitForFunction(() => {
    const o = (
      window as unknown as { __octopoda?: { graph: { getState: () => { status: string } } } }
    ).__octopoda
    return o?.graph.getState().status === 'ready'
  })
}

/** Run a change-set service function in the page (`__octopoda` is the dev handle). */
export function inPage<T>(page: Page, fn: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ([name, rest]) => {
      const o = (window as unknown as { __octopoda: Record<string, (...a: unknown[]) => unknown> })
        .__octopoda
      return o[name as string]!(...(rest as unknown[])) as T
    },
    [fn, args] as const,
  )
}

export function graphOf(page: Page) {
  return page.evaluate(() => {
    const o = (
      window as unknown as {
        __octopoda: {
          graph: {
            getState: () => {
              committed: {
                revision: number
                components: Record<string, { name: string; overrides: Record<string, unknown> }>
              }
            }
          }
        }
      }
    ).__octopoda
    return o.graph.getState().committed
  })
}

/** The backend itself, for heavy setup calls (multipart uploads don't belong on the dev proxy). */
const API = process.env.E2E_API_URL ?? 'http://localhost:8400'

function planForm(arcId: string, plan: Buffer) {
  const form = new FormData()
  form.set('architecture', arcId)
  form.set('file', new Blob([new Uint8Array(plan)], { type: 'application/json' }), 'plan.json')
  return form
}

/** Import a Terraform plan into the architecture and accept the resulting proposal. */
export async function importPlan(
  request: APIRequestContext,
  seeded: { projectId: string; arcId: string; headers: Record<string, string> },
  plan: Buffer,
) {
  const started = await request.post(`${API}/v1/projects/${seeded.projectId}/imports`, {
    headers: { ...seeded.headers, 'Idempotency-Key': crypto.randomUUID() },
    // A fresh FormData per call: Playwright's `{name, mimeType, buffer}` form intermittently
    // throws "Cannot read properties of undefined (reading 'on')" before sending.
    multipart: planForm(seeded.arcId, plan),
  })
  if (!started.ok()) throw new Error(`import start ${started.status()}: ${await started.text()}`)
  const job = await started.json()
  let status = job
  for (let i = 0; i < 60 && !['succeeded', 'failed'].includes(status.status); i++) {
    await new Promise((r) => setTimeout(r, 500))
    status = await (
      await request.get(`${API}/v1/imports/${job.id}`, { headers: seeded.headers })
    ).json()
  }
  if (status.status !== 'succeeded')
    throw new Error(`import ${status.status}: ${JSON.stringify(status.error)}`)
  const accepted = await request.post(`${API}/v1/proposals/${status.proposalId}/accept`, {
    headers: seeded.headers,
    data: {},
  })
  if (!accepted.ok()) throw new Error(`accept failed: ${await accepted.text()}`)
}

type MonacoWindow = {
  __monaco?: { editor: { getModels: () => { getValue(): string; setValue(v: string): void }[] } }
}

/** The `.octo` editor's text, or '' while Monaco is still loading (so expect.poll keeps polling). */
export const editorText = (page: Page) =>
  page.evaluate(
    () => (window as unknown as MonacoWindow).__monaco?.editor.getModels()[0]?.getValue() ?? '',
  )

export const setEditorText = (page: Page, text: string) =>
  page.evaluate(
    (t) => (window as unknown as MonacoWindow).__monaco!.editor.getModels()[0]!.setValue(t),
    text,
  )

type Seeded = Awaited<ReturnType<typeof seedArchitecture>>

/** The local GitHub of `scripts/loop_stack.py` (octopoda-backend); unset on the everyday stack. */
export const LOCAL_GITHUB = process.env.E2E_GITHUB_URL
export const NEEDS_LOCAL_GITHUB =
  'needs the local GitHub: run `pnpm e2e:loop` through `make mvp-loop` in octopoda-backend'

/** A signed-in JSON call that fails loudly. */
export async function call<T = Record<string, unknown>>(
  request: APIRequestContext,
  s: Pick<Seeded, 'headers'>,
  method: 'GET' | 'POST',
  path: string,
  data?: unknown,
): Promise<T> {
  const res = await request.fetch(path.startsWith('/') ? `${API}${path}` : path, {
    method,
    headers: { ...s.headers, 'Idempotency-Key': crypto.randomUUID() },
    ...(method === 'POST' ? { data: data ?? {} } : {}),
  })
  if (!res.ok()) throw new Error(`${method} ${path} ${res.status()}: ${await res.text()}`)
  return (await res.json()) as T
}

export interface LocalPull {
  title: string
  body: string
  state: string
  merged: boolean
  merge_commit_sha: string | null
  html_url: string
  head: { ref: string; sha: string }
  files: { added: string[]; modified: string[]; removed: string[] }
  comments: string[]
}

/**
 * Create a repository on the local GitHub, install the App on it and bind the architecture
 * (`bind: false`: leave that to the studio).
 */
export async function bindLocalRepository(
  request: APIRequestContext,
  s: Seeded,
  { bind = true }: { bind?: boolean } = {},
) {
  if (!LOCAL_GITHUB) throw new Error(NEEDS_LOCAL_GITHUB)
  // The local GitHub never sees the platform token: its control calls carry no credentials.
  const github = async <T>(method: 'GET' | 'POST', path: string, data?: unknown) =>
    call<T>(request, { headers: {} as Seeded['headers'] }, method, `${LOCAL_GITHUB}${path}`, data)
  const repository = await github<{ fullName: string; installation: string; commitSha: string }>(
    'POST',
    '/_fixture/repositories',
    { name: s.orgSlug, example: 'orders-infra' },
  )
  const connect = await call<{ url: string }>(
    request,
    s,
    'POST',
    `/v1/architectures/${s.arcId}/git/connect-url`,
  )
  const state = new URL(connect.url).searchParams.get('state') ?? ''
  const query = new URLSearchParams({ installation_id: repository.installation, state })
  const installed = await call<{ installation: string }>(
    request,
    s,
    'GET',
    `/v1/git/setup?${query}`,
  )
  if (bind)
    await call(request, s, 'POST', `/v1/architectures/${s.arcId}/git/repository`, {
      provider: 'github',
      fullName: repository.fullName,
      installation: installed.installation,
      branch: 'main',
    })
  const base = `/_fixture/repositories/${repository.fullName}`
  return {
    ...repository,
    pull: (number: number) => github<LocalPull>('GET', `${base}/pulls/${number}`),
    decide: (number: number, decision: 'merge' | 'close' | 'reopen') =>
      github<LocalPull>('POST', `${base}/pulls/${number}/${decision}`),
    files: async (ref = 'main') =>
      (
        await github<{ files: Record<string, string> }>(
          'GET',
          `${base}/files?ref=${encodeURIComponent(ref)}`,
        )
      ).files,
  }
}

/**
 * Everything canvas pages and drawings must never change: the graph, the versions, the `.octo`
 * text, the Terraform, the cost and the findings. Compare two snapshots with `toEqual`.
 */
export async function invariants(request: APIRequestContext, s: Pick<Seeded, 'headers' | 'arcId'>) {
  const base = `/v1/architectures/${s.arcId}`
  // `null` where nothing was computed yet (no estimate before the first scan).
  const read = async (path: string) => {
    const res = await request.get(`${API}${base}${path}`, { headers: s.headers })
    if (res.status() === 404) return null
    if (!res.ok()) throw new Error(`GET ${path} ${res.status()}: ${await res.text()}`)
    return (await res.json()) as unknown
  }
  const [graph, versions, dsl, terraform, cost, findings] = await Promise.all(
    ['/graph', '/versions', '/dsl', '/terraform', '/estimate', '/findings'].map(read),
  )
  return { graph, versions, dsl, terraform, cost, findings }
}

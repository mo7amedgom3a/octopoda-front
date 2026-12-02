import type { APIRequestContext, Page } from '@playwright/test'

/** What `POST /v1/auth/dev-token` returns (the fields the tests use). */
export interface Issued {
  accessToken: string
  organization: unknown
  role: string
  scopes: string[]
}

/** Fresh org + project + architecture through the API (via the dev proxy). */
export async function seedArchitecture(request: APIRequestContext, tag: string) {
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
    await request.post(`/v1/orgs/${suffix}/projects`, { data: { name: 'p' }, headers }),
  )
  const arc = await ok<{ id: string }>(
    'architecture',
    await request.post(`/v1/projects/${project.id}/architectures`, {
      data: { name: 'a' },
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
): Promise<Issued> {
  return (
    await request.post('/v1/auth/dev-token', {
      data: { email: `${who}-${orgSlug}@octopoda.local`, orgSlug },
    })
  ).json()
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
const API = process.env.E2E_API_URL ?? 'http://localhost:8000'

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

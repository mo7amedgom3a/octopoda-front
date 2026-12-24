/**
 * W6/W7 for FE-08. The scan leg is real through the execution node's HTTP API and the live shell
 * attaches over WebSocket; the evidence *reads* are stubbed so the decision flows are deterministic.
 * Everything else (versions, architecture, graph, realtime) is the live backend.
 */
import { readFileSync } from 'node:fs'

import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { importPlan, openStudio, seedArchitecture } from './helpers'

const PLAN = readFileSync(
  new URL('../../octopoda-backend/examples/orders-infra/plan.json', import.meta.url),
)

type Seeded = Awaited<ReturnType<typeof seedArchitecture>>

/** The imported graph's ids, so the fixtures point at real components. */
async function graphIds(request: APIRequestContext, s: Seeded) {
  const response = await request.get(`/v1/architectures/${s.arcId}/graph`, {
    headers: s.headers,
  })
  const graph = (await response.json()) as {
    components: Record<string, { id: string; kind: string }> | { id: string; kind: string }[]
  }
  const list = Array.isArray(graph.components) ? graph.components : Object.values(graph.components)
  const byKind: Record<string, string> = {}
  for (const component of list) byKind[component.kind] ??= component.id
  return byKind
}

const SUMMARY = {
  total: 2,
  critical: 1,
  high: 1,
  medium: 0,
  low: 0,
  info: 0,
  unmapped: 0,
  orphaned: 0,
}

const ESTIMATE = {
  evidenceId: 'evd_test',
  versionId: null,
  totalCents: 20_902,
  currency: 'USD',
  basis: 'estimate',
  priceDate: '2026-11-30',
  unallocatedCents: 0,
  hiddenCents: 2_310,
  assumptions: {
    region: 'us-east-1',
    profile: 'growth',
    priceBookVersion: '2026-11-30',
    requestsPerMonth: 5_000_000,
    rps: 2,
    notes: ['Prices are list prices in USD, before discounts.'],
    unpriced: [{ componentId: null, typeKey: 'aws_cloudwatch_log_stream', reason: 'No rule' }],
    hints: [],
  },
  lines: [
    {
      componentId: null,
      label: 'Lambda requests',
      monthlyCents: 10_000,
      category: 'compute',
      isHidden: false,
      formula: '5M requests × $2.00/M',
      hint: null,
    },
    {
      componentId: null,
      label: 'RDS instance hours',
      monthlyCents: 8_000,
      category: 'data',
      isHidden: false,
      formula: '730 h × $0.11',
      hint: null,
    },
    {
      componentId: null,
      label: 'Data transfer',
      monthlyCents: 2_310,
      category: 'network',
      isHidden: true,
      formula: null,
      hint: 'Hidden costs are real spend',
    },
  ],
}

/** Points only the evidence reads at deterministic data; everything else stays real. */
async function stubFindings(page: Page, ids: { bucket: string; db: string }) {
  const findings = [
    {
      id: 'fnd_test1',
      ruleId: 'CKV_AWS_19',
      tool: 'checkov',
      severity: 'critical',
      title: 'S3 bucket is not encrypted with KMS',
      message: 'The bucket has no server-side encryption configuration.',
      componentId: ids.bucket,
      connectionId: null,
      file: 'main.tf',
      line: 42,
      frameworks: ['CIS AWS 2.0'],
      status: 'open',
      firstSeenAt: '2026-12-01T00:00:00Z',
      lastSeenAt: '2026-12-01T00:00:00Z',
      versionId: null,
      runId: 'run_test',
      orphanedAt: null,
      waiver: null,
    },
    {
      id: 'fnd_test2',
      ruleId: 'CKV_AWS_157',
      tool: 'checkov',
      severity: 'high',
      title: 'RDS instance is not Multi-AZ',
      message: 'The database runs in one availability zone.',
      componentId: ids.db,
      connectionId: null,
      file: 'main.tf',
      line: 87,
      frameworks: [],
      status: 'open',
      firstSeenAt: '2026-12-01T00:00:00Z',
      lastSeenAt: '2026-12-01T00:00:00Z',
      versionId: null,
      runId: 'run_test',
      orphanedAt: null,
      waiver: null,
    },
  ]
  const byId = Object.fromEntries(findings.map((finding) => [finding.id, finding]))

  await page.route('**/v1/architectures/*/findings*', async (route) => {
    const severity = new URL(route.request().url()).searchParams.get('severity')
    const rows = severity ? findings.filter((finding) => finding.severity === severity) : findings
    return route.fulfill({ json: { data: rows, summary: SUMMARY, nextCursor: null } })
  })
  await page.route(/\/v1\/findings\/(fnd_test1|fnd_test2)$/, (route) => {
    const id = route.request().url().split('/').pop() ?? ''
    return route.fulfill({ json: byId[id] })
  })
  await page.route('**/v1/findings/*/waive', async (route) => {
    const body = route.request().postDataJSON() as { reason: string; expiresAt: string | null }
    return route.fulfill({
      json: {
        ...findings[0],
        status: 'waived',
        waiver: {
          id: 'evd_w1',
          reason: body.reason,
          waivedBy: '00000000-0000-0000-0000-000000000000',
          expiresAt: body.expiresAt,
          createdAt: '2026-12-01T00:00:00Z',
        },
      },
    })
  })
  await page.route('**/v1/findings/*/waiver', (route) =>
    route.fulfill({ json: { ...findings[0], status: 'open', waiver: null } }),
  )
  await page.route('**/v1/findings/*/fix', (route) =>
    route.fulfill({ status: 201, json: { proposalId: 'prp_test', changeSetId: 'cs_test' } }),
  )
}

async function stubEstimate(page: Page) {
  await page.route('**/v1/architectures/*/estimate*', (route) => route.fulfill({ json: ESTIMATE }))
  await page.route('**/v1/architectures/*/cost-estimate', (route) =>
    route.fulfill({
      json: {
        currency: 'USD',
        region: 'us-east-1',
        profile: 'scale',
        priceBookVersion: '2026-11-30',
        totalMonthlyCents: 19_800,
        hiddenMonthlyCents: 2_000,
        totalsByCategory: {},
        totalsByService: {},
        lines: [],
        unpriced: [],
        assumptions: ['Scale profile: 50M requests/month'],
        hints: [],
      },
    }),
  )
}

test('W6: a scan runs, findings filter, waive and fix', async ({ browser, request }) => {
  test.setTimeout(150_000)
  const s = await seedArchitecture(request, 'fe08')
  await importPlan(request, s, PLAN)
  const ids = await graphIds(request, s)
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  ).newPage()

  await openStudio(page, s.session, s.arcId)
  await page.getByRole('link', { name: 'Security' }).click()
  await expect(page.getByRole('heading', { name: 'Security' })).toBeVisible()
  await expect(page.getByText('Not scanned yet')).toBeVisible()

  // 1 · Run scan: the panel follows the real run to a terminal state, with its steps.
  //   (Without the scanner toolchain or an execution node this run fails; with them it passes.)
  await page.getByRole('button', { name: 'Run scan' }).click()
  const scan = page.getByTestId('scan-panel')
  await expect(scan).toBeVisible({ timeout: 30_000 })
  // The scan opens a dock tab that streams its real node sandbox shell (the page stays put);
  // the panel points at it instead of opening a second connection.
  const block = scan.getByTestId('scan-terminal-block')
  await expect(block).toContainText(/streaming in the terminal|open in the terminal/, {
    timeout: 30_000,
  })
  await block.getByRole('button', { name: 'Show' }).click()
  const docked = page.getByTestId('dock-terminal-scan')
  await expect(docked).toBeVisible()
  // A deployment whose scans don't run on the node sandbox has no live terminal: the tab says so
  // and waits for the saved output instead of connecting.
  const noLive = docked.getByText('live output is not available here')
  await expect
    .poll(
      async () =>
        (await docked.getAttribute('data-state')) !== 'connecting' || (await noLive.isVisible()),
      { timeout: 45_000 },
    )
    .toBe(true)
  const live = !(await noLive.isVisible())
  await expect(scan).toContainText(/Scan (passed|failed|errored|cancelled)/, { timeout: 90_000 })
  // A scan the sandbox ran (not one the node refused, e.g. at capacity) ends live in the visible
  // tab (or, without a live terminal, shows its saved output there), then replays its saved shell
  // output once the sandbox is gone.
  if (/Scan (passed|failed)/.test((await scan.textContent()) ?? '')) {
    if (live) await expect(docked).toHaveAttribute('data-scan', 'done', { timeout: 30_000 })
    else await expect(docked).toHaveAttribute('data-mode', 'replay', { timeout: 30_000 })
    await page.getByRole('button', { name: /^Close Scan / }).click()
    await expect(docked).toHaveCount(0)
    await expect(block).toContainText('saved when the scan finished', { timeout: 15_000 })
    await block.getByRole('button', { name: 'Show the saved output' }).click()
    const saved = page.getByTestId('scan-terminal')
    await expect(saved).toHaveAttribute('data-mode', 'replay')
    await expect(saved).toContainText('kept as a sanitized artifact', { timeout: 15_000 })
  }
  await expect(page).toHaveURL(/[?&]run=run_/)

  // 2 · Deterministic evidence for the reading and decision flows.
  await stubFindings(page, { bucket: ids.aws_s3_bucket ?? '', db: ids.aws_db_instance ?? '' })
  await page.reload()
  await expect(page.getByText('S3 bucket is not encrypted with KMS')).toBeVisible()
  await expect(page.getByRole('button', { name: /All\s*2/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Critical\s*1/ })).toBeVisible()

  // 3 · The severity filter lives in the URL and narrows the table.
  await page.getByRole('button', { name: /Critical\s*1/ }).click()
  await expect(page).toHaveURL(/[?&]severity=critical/)
  await expect(page.getByText('S3 bucket is not encrypted with KMS')).toBeVisible()
  await expect(page.getByText('RDS instance is not Multi-AZ')).toHaveCount(0)
  await page.getByRole('button', { name: /Critical\s*1/ }).click()
  await expect(page.getByText('RDS instance is not Multi-AZ')).toBeVisible()

  // 4 · The canvas carries the same evidence as badges on the nodes.
  await page.getByRole('link', { name: 'Canvas' }).click()
  await expect(page.getByTestId('node-orders-invoices').getByTestId('node-findings')).toContainText(
    '1',
  )
  await page.getByRole('link', { name: 'Security' }).click()

  // 5 · The finding sheet: a waiver needs a reason; revoking returns it to open.
  await page.getByText('S3 bucket is not encrypted with KMS').click()
  await expect(page).toHaveURL(/[?&]finding=fnd_test1/)
  const waiver = page.getByTestId('finding-waiver')
  const waiveButton = waiver.getByRole('button', { name: 'Waive finding' })
  await expect(waiveButton).toBeDisabled()
  await waiver.getByLabel('Reason').fill('Accepted risk until the KMS key policy is approved')
  await expect(waiveButton).toBeEnabled()
  await waiveButton.click()
  await expect(waiver.getByText('Accepted risk until the KMS key policy is approved')).toBeVisible()
  await expect(page.getByText('Finding waived')).toBeVisible()

  await waiver.getByRole('button', { name: 'Revoke waiver' }).click()
  const confirm = page.getByRole('dialog', { name: 'Revoke the waiver?' })
  await confirm.getByRole('button', { name: 'Revoke waiver' }).click()
  await expect(waiver.getByRole('button', { name: 'Waive finding' })).toBeVisible()

  // 6 · Fix → a proposal (never a graph write) → Review opens the ghost diff.
  const fix = page.getByTestId('finding-fix')
  await fix.getByRole('button', { name: 'Propose fix' }).click()
  const dialog = page.getByRole('dialog', { name: 'Propose a fix' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('server_side_encryption_configuration')
  await dialog.getByRole('button', { name: 'Propose fix' }).click()
  await expect(page.getByText('Proposal ready to review')).toBeVisible()
  await expect(page).toHaveURL(/[?&]proposal=prp_test/)
})

test('W7: the cost panel and a what-if profile', async ({ browser, request }) => {
  test.setTimeout(120_000)
  const s = await seedArchitecture(request, 'fe08c')
  await importPlan(request, s, PLAN)
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  ).newPage()
  await stubEstimate(page)

  await openStudio(page, s.session, s.arcId)
  await page.getByRole('link', { name: 'Cost', exact: true }).click()
  const cost = page.getByTestId('cost-panel')
  await expect(cost).toBeVisible()
  await expect(cost).toContainText('$209.02')
  await expect(cost).toContainText('$23.10') // hidden
  await expect(cost.getByRole('table').getByText('Hidden', { exact: true })).toBeVisible()
  await expect(cost.getByText('Data transfer')).toBeVisible()
  await expect(cost.getByText('Not priced')).toBeVisible()

  // What-if: another profile reprices the live graph, with a delta against the pinned estimate.
  await page.getByLabel('Workload profile').click()
  await page.getByRole('option', { name: 'High-scale enterprise' }).click()
  await page.getByRole('button', { name: 'Estimate' }).click()
  await expect(cost).toContainText('$198.00')
  await expect(cost).toContainText('−$11.02/mo')
})

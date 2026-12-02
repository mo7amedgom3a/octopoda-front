import { ApiError } from '@/shared/api/errors'
import {
  durationLabel,
  findingStatus,
  isUnpricedRegion,
  runSummaryLine,
  sizeLabel,
  toJobSteps,
} from '@/features/evidence'
import { buildEvidenceBadges } from '@/services/evidence-badges'
import type { AppModulesEvidenceApiSchemasEstimateOut, FindingOut, RunOut } from '@/shared/api/sdk'

const finding = (overrides: Partial<FindingOut>): FindingOut => ({
  id: 'fnd_1',
  ruleId: 'CKV_AWS_19',
  tool: 'checkov',
  severity: 'high',
  title: 'Encrypt the bucket',
  message: 'The bucket has no KMS encryption.',
  componentId: 'cmp_bucket',
  connectionId: null,
  file: 'main.tf',
  line: 12,
  frameworks: ['CIS'],
  status: 'open',
  firstSeenAt: '2026-12-01T00:00:00Z',
  lastSeenAt: '2026-12-01T00:00:00Z',
  versionId: 'ver_1',
  runId: 'run_1',
  ...overrides,
})

const estimate = (lines: { componentId: string | null; monthlyCents: number }[]) =>
  ({ lines }) as unknown as AppModulesEvidenceApiSchemasEstimateOut

describe('canvas evidence badges', () => {
  it('combines open findings with the worst severity and the cost lines per component', () => {
    const badges = buildEvidenceBadges(
      [
        finding({ id: 'f1', componentId: 'cmp_a', severity: 'high' }),
        finding({ id: 'f2', componentId: 'cmp_a', severity: 'critical' }),
        finding({ id: 'f3', componentId: 'cmp_b', severity: 'info' }),
        finding({ id: 'f4', componentId: null }),
      ],
      estimate([
        { componentId: 'cmp_a', monthlyCents: 1200 },
        { componentId: 'cmp_a', monthlyCents: 800 },
        { componentId: 'cmp_c', monthlyCents: 400 },
        { componentId: null, monthlyCents: 9999 },
      ]),
    )
    expect(badges.get('cmp_a')).toEqual({ severity: 'critical', findings: 2, costCents: 2000 })
    expect(badges.get('cmp_b')).toEqual({ severity: 'info', findings: 1, costCents: null })
    expect(badges.get('cmp_c')).toEqual({ severity: null, findings: 0, costCents: 400 })
    expect(badges.size).toBe(3)
  })

  it('returns nothing when the version has no evidence yet', () => {
    expect(buildEvidenceBadges([], null).size).toBe(0)
  })
})

describe('evidence presentation', () => {
  it('maps run steps for JobProgress and keeps the useful message', () => {
    expect(
      toJobSteps([
        { name: 'checkov', status: 'passed', attempt: 1, message: '11 findings' },
        { name: 'trivy', status: 'failed', attempt: 1, message: 'tool crashed' },
      ]),
    ).toEqual([
      { name: 'checkov', status: 'passed', detail: '11 findings' },
      { name: 'trivy', status: 'failed', detail: 'tool crashed' },
    ])
  })

  it('summarises a passed run with findings and cost', () => {
    const run = {
      status: 'passed',
      summary: { total: 11 },
      estimateTotalCents: 20_902,
    } as unknown as RunOut
    expect(runSummaryLine(run)).toBe('Scan passed · 11 findings · $209.02/mo')
  })

  it('never quotes a findings count for a failed scan, and marks a partial cost', () => {
    const failed = {
      status: 'failed',
      summary: { total: 0 },
      estimateTotalCents: 2_500,
    } as unknown as RunOut
    expect(runSummaryLine(failed)).toBe('Scan failed · cost only · $25.00/mo')
    const bare = { status: 'failed', summary: { total: 0 }, estimateTotalCents: null } as unknown as RunOut
    expect(runSummaryLine(bare)).toBe('Scan failed')
  })

  it('marks an orphaned finding over its status', () => {
    expect(findingStatus({ status: 'open', orphanedAt: '2026-12-01T00:00:00Z' }).label).toBe(
      'Orphaned',
    )
    expect(findingStatus({ status: 'waived', orphanedAt: null }).tone).toBe('waived')
    expect(findingStatus({ status: 'open', orphanedAt: null }).tone).toBe('open')
  })

  it('formats sizes and durations for humans', () => {
    expect(sizeLabel(840)).toBe('840 B')
    expect(sizeLabel(12 * 1024)).toBe('12.0 KB')
    expect(durationLabel('2026-12-01T00:00:00Z', '2026-12-01T00:00:59Z')).toBe('59s')
    expect(durationLabel(null, null)).toBeNull()
  })

  it('recognises the unpriced-region answer', () => {
    const error = new ApiError({
      status: 422,
      code: 'OCTO_COST_UNSUPPORTED_REGION',
      message: 'No prices for me-central-1',
    })
    expect(isUnpricedRegion(error)).toBe(true)
    expect(isUnpricedRegion(new Error('nope'))).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'

import {
  approveBlocker,
  changedFiles,
  codeState,
  codeStepsText,
  diagnostics,
  location,
  patchLines,
  pendingCode,
  planCountsText,
  verdict,
} from '@/features/terraform-code'
import type { TerraformCodeOut } from '@/shared/api/sdk'

function code(overrides: Partial<TerraformCodeOut> = {}): TerraformCodeOut {
  return {
    id: 'tfc_1',
    architectureId: 'arc_1',
    status: 'draft',
    origin: 'agent',
    baseRevision: 3,
    headRevision: 3,
    stale: false,
    approvable: true,
    bundleHash: 'h',
    fileCount: 2,
    validation: {
      passed: true,
      verified: true,
      steps: [
        { name: 'fmt', ok: false },
        { name: 'validate', ok: true },
        { name: 'plan', ok: true },
      ],
      plan: { add: 4, change: 0, destroy: 0 },
      repairs: 1,
    },
    contract: { passed: true, covered: 2, components: 2, issues: [] },
    createdBy: { type: 'agent' },
    createdAt: '2026-12-09T00:00:00Z',
    ...overrides,
  }
}

describe('terraform code helpers', () => {
  it('names which Terraform is in force', () => {
    expect(codeState(undefined)).toBe('static')
    expect(codeState({ latest: code() })).toBe('static')
    expect(codeState({ approved: code({ status: 'approved' }) })).toBe('code')
    expect(codeState({ approved: code({ status: 'approved', stale: true }) })).toBe('stale')
  })

  it('offers only a draft for review', () => {
    expect(pendingCode({ latest: code() })?.id).toBe('tfc_1')
    expect(pendingCode({ latest: code({ status: 'rejected' }) })).toBeNull()
  })

  it('summarises the sandbox steps and plan counts', () => {
    expect(codeStepsText(code().validation)).toBe('fmt ✗ · validate ✓ · plan ✓')
    expect(planCountsText(code().validation)).toBe('+4 ~0 −0')
    expect(
      planCountsText({ passed: false, verified: true, plan: { skipped: 'no plan' } }),
    ).toBeNull()
    expect(
      planCountsText({
        passed: true,
        verified: true,
        plan: { add: 1, change: 2, destroy: 3, replace: 1 },
      }),
    ).toBe('+1 ~2 −3 ±1')
  })

  it('blocks approval until verified, contract-clean and fresh', () => {
    expect(approveBlocker(code())).toBeNull()
    expect(verdict(code())).toBe('passed')
    expect(approveBlocker(code({ stale: true }))).toMatch(/architecture changed/)
    expect(
      approveBlocker(
        code({ validation: { passed: false, verified: false, skipped: 'sandbox off' } }),
      ),
    ).toBe('Not verified: sandbox off')
    const broken = code({ contract: { passed: false, covered: 1, components: 2 } })
    expect(approveBlocker(broken)).toMatch(/contract/)
    expect(verdict(broken)).toBe('failed')
    expect(approveBlocker(code({ status: 'approved' }))).toMatch(/Only a draft/)
  })

  it('normalises diagnostics and locations', () => {
    const diags = diagnostics({
      passed: false,
      verified: true,
      diagnostics: [
        { severity: 'error', summary: 'Unsupported argument', file: 'main.tf', line: 7 },
        {},
      ],
    })
    expect(diags[0]).toEqual({
      severity: 'error',
      summary: 'Unsupported argument',
      file: 'main.tf',
      line: 7,
    })
    expect(diags[1]).toEqual({ severity: 'error', summary: 'Diagnostic', file: null, line: null })
    expect(location('main.tf', 7)).toBe('main.tf:7')
    expect(location(null, 7)).toBe('')
  })

  it('classifies unified diff lines', () => {
    const lines = patchLines('--- a/main.tf\n+++ b/main.tf\n@@ -1 +1 @@\n-old\n+new\n same\n')
    expect(lines.map((line) => line.kind)).toEqual([
      'meta',
      'meta',
      'hunk',
      'remove',
      'add',
      'context',
    ])
    expect(patchLines(undefined)).toEqual([])
  })

  it('sends an edit only when something changed', () => {
    expect(changedFiles({ 'a.tf': 'x' }, { 'a.tf': 'x' })).toBeNull()
    expect(changedFiles({ 'a.tf': 'x' }, { 'a.tf': 'y' })).toEqual({ 'a.tf': 'y' })
  })
})

import { describe, expect, it } from 'vitest'

import {
  bindingsText,
  blockingIssues,
  pendingDraft,
  reviewState,
  stepsText,
  valueText,
} from '@/features/terraform-plans'
import type { TerraformPlanOut } from '@/shared/api/sdk'

function plan(overrides: Partial<TerraformPlanOut> = {}): TerraformPlanOut {
  return {
    id: 'tfp_1',
    architectureId: 'arc_1',
    status: 'draft',
    baseRevision: 3,
    headRevision: 3,
    stale: false,
    spec: {},
    issues: [],
    createdBy: { type: 'agent', id: 'octopoda-terraform' },
    createdAt: '2026-12-05T00:00:00Z',
    ...overrides,
  }
}

describe('terraform plan review helpers', () => {
  it('names the review state from the plan in force', () => {
    expect(reviewState(undefined)).toBe('unreviewed')
    expect(reviewState({ latest: plan(), approved: null })).toBe('unreviewed')
    expect(reviewState({ approved: plan({ status: 'approved' }) })).toBe('reviewed')
    expect(reviewState({ approved: plan({ status: 'approved', stale: true }) })).toBe('stale')
  })

  it('offers only a draft for review', () => {
    expect(pendingDraft({ latest: plan() })?.id).toBe('tfp_1')
    expect(pendingDraft({ latest: plan({ status: 'approved' }) })).toBeNull()
  })

  it('counts only errors as blocking', () => {
    const issues = [
      { severity: 'error' as const, code: 'unknown_attribute', path: 'variables[0]', message: 'x' },
      {
        severity: 'warning' as const,
        code: 'unknown_output_attribute',
        path: 'outputs[0]',
        message: 'y',
      },
    ]
    expect(blockingIssues(plan({ issues }))).toBe(1)
  })

  it('formats values, bindings and sandbox steps', () => {
    expect(valueText('db.t3.micro')).toBe('"db.t3.micro"')
    expect(valueText(3)).toBe('3')
    expect(valueText(null)).toBe('null')
    expect(valueText(undefined)).toBe('—')
    expect(
      bindingsText([
        { component: 'orders-db', attr: 'instance_class' },
        { component: 'api', attr: 'memory_size' },
      ]),
    ).toBe('orders-db.instance_class, api.memory_size')
    expect(stepsText(plan())).toBeNull()
    expect(
      stepsText(
        plan({
          validation: {
            passed: false,
            steps: [
              { name: 'fmt', ok: true },
              { name: 'tflint', ok: false },
              { name: 'test', ok: false, skipped: true },
            ],
          },
        }),
      ),
    ).toBe('fmt ✓ · tflint ✗ · test –')
  })
})

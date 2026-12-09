import { describe, expect, it } from 'vitest'

import {
  assessment,
  autoApplyView,
  isGitConflict,
  needsAttention,
  onboardingSteps,
  otherIac,
} from '@/features/git'
import type { OnboardingOut, SyncStateOut } from '@/shared/api/sdk'

function onboarding(overrides: Partial<OnboardingOut>, steps: string[] = []): OnboardingOut {
  return {
    id: 'onb_1',
    architectureId: 'arc_1',
    status: 'running',
    path: null,
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:00Z',
    ...overrides,
    report: {
      steps: steps.map((step) => ({ step, at: '2026-12-08T10:00:00Z' })),
      ...(overrides.report ?? {}),
    },
  }
}

const statuses = (value: OnboardingOut) => onboardingSteps(value).map((step) => step.status)

describe('onboarding steps', () => {
  it('starts at reading the repository', () => {
    expect(statuses(onboarding({ status: 'queued' }))).toEqual([
      'running',
      'pending',
      'pending',
      'pending',
      'pending',
    ])
  })

  it('detect and import are recorded when they finish; the next step is the one running', () => {
    expect(statuses(onboarding({ path: 'import' }, ['snapshot', 'detect']))).toEqual([
      'done',
      'done',
      'running',
      'pending',
      'pending',
    ])
    expect(statuses(onboarding({ path: 'import' }, ['snapshot', 'detect', 'import']))).toEqual([
      'done',
      'done',
      'done',
      'running',
      'pending',
    ])
  })

  it('a design waiting on the choices says so', () => {
    const steps = onboardingSteps(
      onboarding({ path: 'design', status: 'waiting' }, ['snapshot', 'detect', 'design']),
    )
    expect(steps.map((step) => step.status)).toEqual([
      'done',
      'done',
      'waiting',
      'pending',
      'pending',
    ])
    expect(steps[2]?.name).toBe('Design from the repository')
    expect(steps[2]?.detail).toMatch(/answers/)
  })

  it('marks the step in flight as failed', () => {
    const failed = onboarding(
      {
        path: 'design',
        status: 'failed',
        report: { error: { step: 'design', message: 'no model' } },
      },
      ['snapshot', 'detect', 'design', 'failed'],
    )
    expect(statuses(failed)).toEqual(['done', 'done', 'failed', 'pending', 'pending'])
  })

  it('a finished onboarding is all done, with a skipped assessment shown as such', () => {
    const done = onboarding(
      { path: 'import', status: 'succeeded', report: { assessment: { skipped: 'no sandbox' } } },
      ['snapshot', 'detect', 'import', 'assess', 'report'],
    )
    const steps = onboardingSteps(done)
    expect(steps.map((step) => step.status)).toEqual(['done', 'done', 'done', 'skipped', 'done'])
    expect(steps[3]?.detail).toBe('no sandbox')
    expect(assessment(done)).toEqual({ skipped: 'no sandbox' })
  })

  it('reads other IaC defensively', () => {
    const value = onboarding({
      report: {
        otherIac: [
          { type: 'compose', root: '.', files: ['docker-compose.yml'], usedAs: 'design input' },
          'junk',
        ],
      },
    })
    expect(otherIac(value)).toEqual([
      { type: 'compose', root: '.', files: ['docker-compose.yml'], usedAs: 'design input' },
    ])
  })
})

describe('auto-apply outcome', () => {
  it('explains why a merge is held and names the proposals to review', () => {
    expect(autoApplyView({ status: 'held', reason: 'first-import', pending: ['prp_1'] })).toEqual({
      status: 'held',
      text: 'The last merge waits for review: the first import of a repository is always reviewed by a person.',
      proposals: ['prp_1'],
      paths: [],
    })
  })

  it('counts applied versions', () => {
    expect(autoApplyView({ status: 'applied', versions: ['ver_1'] })?.text).toBe(
      'The last merge was applied as a new version.',
    )
  })

  it('ignores anything unexpected', () => {
    expect(autoApplyView(null)).toBeNull()
    expect(autoApplyView({ status: 42 })).toBeNull()
  })
})

describe('attention', () => {
  const base = {
    state: 'in_sync',
    conflict: false,
    autoApply: { status: 'conflict', proposalId: 'prp_9' },
  } as unknown as SyncStateOut

  it('a conflict proposal is recognised', () => {
    expect(isGitConflict(base, 'prp_9')).toBe(true)
    expect(isGitConflict(base, 'prp_1')).toBe(false)
    expect(isGitConflict(null, 'prp_9')).toBe(false)
  })

  it('only diverged or conflicted syncs need a person', () => {
    expect(needsAttention(base)).toBe(false)
    expect(needsAttention({ ...base, state: 'diverged' })).toBe(true)
    expect(needsAttention({ ...base, conflict: true })).toBe(true)
    expect(needsAttention(null)).toBe(false)
  })
})

describe('a held merge decided on the platform', () => {
  it('reads as resolved and no longer as a conflict', () => {
    const outcome = { status: 'conflict', proposalId: 'prp_9', resolved: true }
    expect(autoApplyView(outcome)).toMatchObject({ status: 'resolved', proposals: [] })
    expect(isGitConflict({ autoApply: outcome } as unknown as SyncStateOut, 'prp_9')).toBe(false)
    expect(
      autoApplyView({ status: 'held', reason: 'first-import', pending: ['prp_1'], resolved: true })
        ?.text,
    ).toBe('The last merge was reviewed on the platform.')
  })
})

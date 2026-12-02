import { describe, expect, it } from 'vitest'

import { importSteps } from '@/features/imports'
import type { ImportJobOut, ImportLogEntryOut } from '@/shared/api/sdk'

const job = (status: string) => ({ status }) as ImportJobOut
const at = (step: string) => ({ at: '', type: 'job.progress', payload: { step } }) as ImportLogEntryOut
const states = (status: string, steps: string[]) =>
  importSteps(job(status), steps.map(at)).map((s) => s.status)

describe('import steps from the progress log', () => {
  it('follows the runner: sanitize and map end, propose starts, done ends', () => {
    expect(states('queued', [])).toEqual(['pending', 'pending', 'pending'])
    expect(states('running', [])).toEqual(['running', 'pending', 'pending'])
    expect(states('running', ['sanitize'])).toEqual(['done', 'running', 'pending'])
    expect(states('running', ['sanitize', 'map', 'propose'])).toEqual(['done', 'done', 'running'])
    expect(states('succeeded', ['sanitize'])).toEqual(['done', 'done', 'done'])
  })

  it('marks the step it stopped on as failed', () => {
    expect(states('quarantined', [])).toEqual(['failed', 'pending', 'pending'])
    expect(states('failed', ['sanitize', 'map'])).toEqual(['done', 'done', 'failed'])
  })
})

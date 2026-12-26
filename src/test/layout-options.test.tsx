import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import { listenCanvasCommands } from '@/shared/lib/canvas-commands'

import { LayoutDraftCard } from '../features/agent/components/LayoutDraftCard'

const options = [
  {
    draftId: 'ldr_az',
    title: 'By availability zone',
    reason: 'Fewest crossings.',
    recommended: true,
  },
  { draftId: 'ldr_flow', title: 'Left to right', reason: 'Follows the request.' },
]

test('the chat card lists the arrangements and previews the one picked', async () => {
  const seen = vi.fn()
  const stop = listenCanvasCommands(seen)
  render(<LayoutDraftCard report={{ draftId: 'ldr_az', options }} />)
  const rows = within(screen.getByRole('list', { name: 'Arrangements' })).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('Recommended')
  expect(rows[1]).not.toHaveTextContent('Recommended')
  await userEvent.click(screen.getByRole('button', { name: 'Preview Left to right' }))
  expect(seen).toHaveBeenCalledWith({ type: 'preview-layout', draftId: 'ldr_flow' })
  stop()
})

test('one arrangement keeps the plain card (and reports of older chats still open)', () => {
  render(<LayoutDraftCard report={{ draftId: 'ldr_1' }} />)
  expect(screen.getByRole('button', { name: 'Preview on canvas' })).toBeInTheDocument()
})

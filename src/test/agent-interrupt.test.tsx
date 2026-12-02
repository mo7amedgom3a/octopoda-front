import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import { InterruptCard } from '@/features/agent'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

function show(interrupt: { kind: 'question' | 'approval'; prompt: string; options: string[] }, resolved?: { answer?: string; approve?: boolean }) {
  return render(
    <QueryClientProvider client={client}>
      <InterruptCard runId="agr_1" sessionId="ses_1" interrupt={interrupt} resolved={resolved} />
    </QueryClientProvider>,
  )
}

describe('InterruptCard', () => {
  it('asks for approval with Approve / Decline', () => {
    show({ kind: 'approval', prompt: 'The proposal removes 1 item.', options: ['approve', 'decline'] })
    expect(screen.getByText('Approval needed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Decline' })).toBeEnabled()
  })

  it('asks a question with a text answer', () => {
    show({ kind: 'question', prompt: 'Which queue should it consume?', options: [] })
    expect(screen.getByText('The agent needs an answer')).toBeInTheDocument()
    expect(screen.getByLabelText('Your answer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send answer' })).toBeDisabled()
  })

  it('turns into a record once answered', () => {
    show({ kind: 'approval', prompt: 'The proposal removes 1 item.', options: [] }, { approve: false })
    expect(screen.getByText('Declined')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })
})

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import { answerLines, InterruptCard, parseAgentEvent, recommendedAnswers } from '@/features/agent'

import { server } from './msw'

const QUESTIONS = [
  {
    id: 'users',
    prompt: 'How many people will use it in a month?',
    options: [
      { id: 'lt100', label: 'Under 100' },
      { id: '100_1k', label: '100 to 1,000' },
    ],
    recommended: '100_1k',
    why: 'Sizes the database.',
  },
  {
    id: 'budget',
    prompt: 'What monthly AWS budget should it fit?',
    options: [
      { id: 'lt50', label: 'Under $50' },
      { id: 'gt1k', label: 'Over $1,000' },
    ],
    recommended: 'lt50',
  },
]
const CHOICES = {
  kind: 'choices' as const,
  prompt: 'A few choices to size the design',
  questions: QUESTIONS,
  allowNote: true,
}
const REVIEW = {
  kind: 'choices' as const,
  prompt: 'Review the design before I create the proposal',
  stage: 'review',
  questions: [
    {
      id: 'decision',
      prompt: 'How should I continue?',
      options: [
        { id: 'create', label: 'Create the proposal' },
        { id: 'resilient', label: 'Make it more resilient' },
        { id: 'cancel', label: 'Cancel' },
      ],
      recommended: 'create',
    },
  ],
}

function show(interrupt: Parameters<typeof InterruptCard>[0]['interrupt'], resolved?: object) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <InterruptCard runId="agr_1" sessionId="ses_1" interrupt={interrupt} resolved={resolved} />
    </QueryClientProvider>,
  )
}

function captureResume(): { body: unknown } {
  const seen: { body: unknown } = { body: null }
  server.use(
    http.post('*/v1/agent/runs/agr_1/resume', async ({ request }) => {
      seen.body = await request.json()
      return HttpResponse.json({ error: { code: 'X', message: 'stop here' } }, { status: 500 })
    }),
  )
  return seen
}

describe('InterruptCard choices', () => {
  it('asks the requirements as options and sends the chosen ids', async () => {
    const seen = captureResume()
    show(CHOICES)
    expect(screen.getByText('Pick your requirements')).toBeInTheDocument()
    const send = screen.getByRole('button', { name: /Send answers/ })
    expect(send).toBeDisabled()
    expect(screen.queryByRole('textbox', { name: /How many/ })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: /Under 100/ }))
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument()
    expect(send).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: /Over \$1,000/ }))
    expect(send).toBeEnabled()
    await userEvent.type(screen.getByLabelText(/Anything else/), 'Gulf customers only')
    await userEvent.click(send)

    await waitFor(() =>
      expect(seen.body).toEqual({
        answers: { users: ['lt100'], budget: ['gt1k'] },
        note: 'Gulf customers only',
      }),
    )
  })

  it('fills the suggested answers in one click', async () => {
    show(CHOICES)
    await userEvent.click(screen.getByRole('button', { name: /Use suggested/ }))
    expect(screen.getByRole('radio', { name: /100 to 1,000/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('radio', { name: /Under \$50/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('button', { name: /Send answers/ })).toBeEnabled()
  })

  it('reviews the design with one-click decisions', async () => {
    const seen = captureResume()
    show(REVIEW)
    expect(screen.getByText('Review the design')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Make it more resilient' }))
    await waitFor(() => expect(seen.body).toEqual({ answers: { decision: ['resilient'] } }))
  })

  it('asks placement with each option’s effect', () => {
    show({
      kind: 'choices',
      stage: 'placement',
      prompt: 'Where should the EC2 instance go?',
      questions: [
        {
          id: 'aws_instance:tier',
          prompt: 'Should the instance be public or private?',
          options: [
            { id: 'private', label: 'Private subnet (recommended)', hint: 'No public IP.' },
            { id: 'public', label: 'Public subnet', hint: 'Gets a public IP.' },
          ],
          recommended: 'private',
        },
      ],
    })
    expect(screen.getByText('Choose where it goes')).toBeInTheDocument()
    expect(screen.getByText('No public IP.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Private subnet/ })).toBeInTheDocument()
  })

  it('keeps a readable record once answered', () => {
    show(CHOICES, { answers: { users: ['100_1k'], budget: ['lt50'] }, note: 'Gulf only' })
    expect(screen.getByText('Answered')).toBeInTheDocument()
    expect(
      screen.getByText('How many people will use it in a month: 100 to 1,000'),
    ).toBeInTheDocument()
    expect(screen.getByText('Note: Gulf only')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('offers a question’s options as one-click answers', () => {
    show({ kind: 'question', prompt: 'Which runtime?', options: ['python', 'node'] })
    expect(screen.getByRole('button', { name: 'python' })).toBeEnabled()
    expect(screen.getByLabelText('Your answer')).toBeInTheDocument()
  })
})

describe('choices helpers and schema', () => {
  it('parses a choices interrupt and a proposal sized for requirements', () => {
    const event = parseAgentEvent('agent.interrupt', {
      sessionId: 'ses_1',
      runId: 'agr_1',
      seq: 4,
      interrupt: CHOICES,
    })
    expect(event?.type === 'agent.interrupt' && event.interrupt.questions?.length).toBe(2)
    const proposal = parseAgentEvent('agent.proposal', {
      sessionId: 'ses_1',
      runId: 'agr_1',
      seq: 9,
      proposalId: 'prp_1',
      requirements: {
        labels: ['Budget: Under $50'],
        tier: 'lean',
        budgetFit: { budget: 'Under $50', fits: true, proposedCents: 4200 },
      },
    })
    expect(proposal?.type === 'agent.proposal' && proposal.requirements?.tier).toBe('lean')
  })

  it('labels answers and picks the suggested options', () => {
    expect(recommendedAnswers(QUESTIONS)).toEqual({ users: ['100_1k'], budget: ['lt50'] })
    expect(answerLines(QUESTIONS, { budget: ['gt1k'] })).toEqual([
      'What monthly AWS budget should it fit: Over $1,000',
    ])
  })
})

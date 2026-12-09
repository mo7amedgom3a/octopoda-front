import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import { AgentProposalCard, stepLabel } from '@/features/agent'

const review = {
  proposal: { data: { status: 'open', title: 'Add a queue', impact: {}, client: null } },
  changeSet: { data: { baseRevision: 3 } },
  stale: false,
  head: 3 as number | null,
}

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/features/proposals', async (original) => ({
  ...(await original<typeof import('@/features/proposals')>()),
  diffCounts: () => null,
  useProposalReview: () => review,
}))

const PASSED = {
  ok: true,
  attempt: 2,
  steps: ['fmt', 'init', 'validate', 'plan'].map((id) => ({ id, ok: true })),
  diagnostics: [],
  plan: { ok: true, add: 5, change: 0, destroy: 0, missing: [] },
}

function show(report: Record<string, unknown>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AgentProposalCard arcId="arc_1" proposalId="prp_1" report={report} />
    </QueryClientProvider>,
  )
}

describe('agent proposal card: sandbox test and head sync', () => {
  beforeEach(() => {
    review.stale = false
    review.head = 3
  })

  it('shows each Terraform command the sandbox ran and what the plan would do', () => {
    show({ verify: PASSED })
    const verify = screen.getByTestId('agent-verify')
    expect(verify).toHaveAttribute('data-state', 'passed')
    expect(verify).toHaveTextContent('Tested in a sandbox · fixed after 1 retry')
    for (const step of ['fmt', 'init', 'validate', 'plan']) {
      expect(verify.querySelector(`[data-step="${step}"]`)).toHaveAttribute('data-ok', 'true')
    }
    expect(screen.getByTestId('agent-plan')).toHaveTextContent('+5 to add')
  })

  it('lists the diagnostics of a failed test', () => {
    show({
      verify: {
        ok: false,
        steps: [
          { id: 'fmt', ok: true },
          { id: 'validate', ok: false },
        ],
        diagnostics: ['error: Unsupported argument (modules/data/main.tf:4)'],
      },
    })
    expect(screen.getByTestId('agent-verify')).toHaveAttribute('data-state', 'failed')
    expect(screen.getByText(/Unsupported argument/)).toBeInTheDocument()
  })

  it('says when the sandbox could not run', () => {
    show({ verify: { ok: null, skipped: 'The sandbox is down' } })
    expect(screen.getByTestId('agent-verify')).toHaveTextContent(
      'Sandbox test skipped: The sandbox is down',
    )
  })

  it('says the proposal was rebased when the head moved under the run', () => {
    show({ verify: PASSED, sync: { state: 'rebased', fromRevision: 2, toRevision: 3 } })
    expect(screen.getByTestId('agent-sync')).toHaveAttribute('data-state', 'rebased')
    expect(screen.getByTestId('agent-sync')).toHaveTextContent('rebased onto revision 3')
  })

  it('warns when a later edit overlaps the proposal', () => {
    review.stale = true
    review.head = 6
    show({ verify: PASSED, sync: { state: 'rebased', toRevision: 3 } })
    const sync = screen.getByTestId('agent-sync')
    expect(sync).toHaveAttribute('data-state', 'stale')
    expect(sync).toHaveTextContent('revision 3 → 6')
  })

  it('shows where each networked resource went and what secures it', () => {
    show({
      placement: [
        {
          handle: 'api-server',
          kind: 'aws_instance',
          vpc: 'main-vpc',
          subnet: 'app-a',
          tier: 'private',
          az: 'us-east-1a',
          securityGroups: [{ handle: 'api-server-sg', how: 'new' }],
          why: 'private subnet `app-a`, because no route to an internet gateway',
        },
        {
          handle: 'orders-lb',
          kind: 'aws_lb',
          vpc: 'main-vpc',
          subnet: 'edge-1',
          tier: 'public',
          az: 'us-east-1a',
          securityGroups: [{ handle: 'orders-lb_sg', how: 'companion' }],
          why: 'an internet-facing load balancer',
        },
      ],
    })
    const list = screen.getByTestId('agent-placement')
    const server = list.querySelector('[data-handle="api-server"]')
    expect(server).toHaveTextContent('api-server → private app-a · us-east-1a · main-vpc')
    expect(server).toHaveTextContent('secured by api-server-sg (new)')
    expect(server?.querySelector('[data-tier]')).toHaveAttribute('data-tier', 'private')
    expect(list.querySelector('[data-handle="orders-lb"]')).toHaveTextContent(
      'orders-lb_sg (automatic)',
    )
    expect(stepLabel('placement', 'iac', { placed: ['a', 'b'] })).toBe('Placed 2 in the network')
  })

  it('shows the placement the person chose and what it means', () => {
    show({
      placementAnswers: [
        {
          kind: 'aws_instance',
          display: 'EC2 instance',
          question: 'tier',
          label: 'Private subnet (recommended)',
          effect: 'No public IP. Only resources inside the VPC can reach it.',
        },
        {
          kind: 'aws_instance',
          display: 'EC2 instance',
          question: 'access',
          label: 'EC2 Instance Connect Endpoint',
          effect: 'SSH (22) only from the endpoint’s security group.',
        },
      ],
    })
    const list = screen.getByTestId('agent-placement-choices')
    expect(list.querySelector('[data-question="tier"]')).toHaveTextContent(
      'EC2 instance: Private subnet',
    )
    expect(list.querySelector('[data-question="access"]')).toHaveTextContent(
      'SSH (22) only from the endpoint’s security group.',
    )
  })

  it('labels the sandbox and sync steps', () => {
    expect(stepLabel('scan', 'security', { target: 'head' })).toBe(
      'Security scan · current architecture (Checkov, sandbox)',
    )
    expect(stepLabel('sandbox', 'iac', { attempt: 1 })).toBe(
      'Sandbox test · fmt, init, validate, plan',
    )
    expect(stepLabel('sandbox', 'iac', { attempt: 3 })).toBe('Sandbox test · retry 2')
    expect(stepLabel('sync', 'iac', { fromRevision: 4, toRevision: 6 })).toBe(
      'Architecture changed · r4 → r6',
    )
  })
})

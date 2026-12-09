import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConnectionsScreen } from '@/features/connections'
import type { McpSetupOut, TokenCreatedOut, TokenOut } from '@/shared/api/sdk'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { useSession } from '@/stores/session.store'

import { server } from './msw'

const ENDPOINT = 'http://127.0.0.1:8000/v1/mcp'
const SECRET = 'oct_abcdefgh_0123456789abcdef'

const SETUP: McpSetupOut = {
  server: { name: 'octopoda', version: '0.2.0' },
  protocolVersions: ['2026-07-28', '2025-11-25', '2025-06-18'],
  endpointUrl: ENDPOINT,
  transport: 'streamable-http',
  authModes: ['bearer'],
  scopes: [
    { value: 'arch:read', label: 'Read architectures', description: 'Read graphs and validate.' },
    { value: 'arch:propose', label: 'Propose changes', description: 'Create proposals.' },
    { value: 'evidence:read', label: 'Read evidence', description: 'Read findings and cost.' },
    { value: 'proofs:request', label: 'Request proofs', description: 'Reserved.' },
  ],
  defaultScopes: ['arch:read', 'arch:propose', 'evidence:read'],
  clients: [
    {
      key: 'claude-code',
      name: 'Claude Code',
      kind: 'cli',
      auth: 'token',
      summary: "Anthropic's terminal agent.",
      docsPath: 'docs/mcp/claude-code.md',
      snippets: [
        {
          label: 'Add the server',
          language: 'bash',
          code: 'claude mcp add --transport http octopoda {endpoint} --header "Authorization: Bearer {token}"',
        },
      ],
      notes: ['Run /mcp to verify.'],
    },
    {
      key: 'cursor',
      name: 'Cursor',
      kind: 'ide',
      auth: 'token',
      summary: "Cursor's agent.",
      docsPath: 'docs/mcp/cursor.md',
      snippets: [{ label: 'mcp.json', language: 'json', code: '{"url": "{endpoint}"}' }],
      notes: [],
    },
  ],
}

const TOKENS: TokenOut[] = [
  {
    id: 'tok_1',
    name: 'claude-code',
    kind: 'mcp',
    tokenPrefix: 'oct_AAAA1111',
    scopes: ['arch:read', 'arch:propose'],
    createdAt: '2026-12-04T10:00:00Z',
    createdBy: 'usr_1',
    lastUsedAt: '2026-12-04T11:00:00Z',
    expiresAt: null,
    revokedAt: null,
  },
  {
    id: 'tok_2',
    name: 'old-agent',
    kind: 'mcp',
    tokenPrefix: 'oct_BBBB2222',
    scopes: ['arch:read'],
    createdAt: '2026-11-01T10:00:00Z',
    lastUsedAt: null,
    expiresAt: null,
    revokedAt: '2026-11-02T10:00:00Z',
  },
]

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ConnectionsScreen org="acme" />
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

function useHandlers(options: { onCreated?: (body: unknown) => void; onRevoked?: () => void } = {}) {
  server.use(
    http.get('*/v1/mcp/setup', () => HttpResponse.json(SETUP)),
    http.get('*/v1/orgs/:org/tokens', () => HttpResponse.json({ data: TOKENS })),
    http.get('*/v1/mcp/tools', () =>
      HttpResponse.json({
        server: { name: 'octopoda', version: '0.2.0' },
        protocolVersions: ['2026-07-28'],
        endpoint: '/v1/mcp',
        tools: [
          { name: 'get_architecture', description: 'Read the graph.' },
          { name: 'propose_changes', description: 'Create a proposal.' },
        ],
      }),
    ),
    http.post('*/v1/orgs/:org/tokens', async ({ request }) => {
      const body = await request.json()
      options.onCreated?.(body)
      const created: TokenCreatedOut = {
        ...TOKENS[0]!,
        id: 'tok_new',
        name: 'Claude Code',
        secret: SECRET,
      }
      return HttpResponse.json(created, { status: 201 })
    }),
    http.delete('*/v1/orgs/:org/tokens/:tokenId', () => {
      options.onRevoked?.()
      return new HttpResponse(null, { status: 204 })
    }),
  )
}

beforeEach(() => {
  useSession.setState({ token: 'dev-token', role: 'engineer', email: 'dev@octopoda.local' })
})

afterEach(() => {
  useSession.setState({ token: null, role: null, email: null })
})

describe('settings → connections', () => {
  it('shows the endpoint and a copyable recipe with a token placeholder', async () => {
    useHandlers()
    renderScreen()

    expect(await screen.findByText('MCP endpoint')).toBeInTheDocument()
    expect(screen.getAllByText(ENDPOINT).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/claude mcp add --transport http octopoda/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/oct_…/).length).toBeGreaterThan(0)
    expect(screen.getByText('arch:propose')).toBeInTheDocument()
  })

  it('creates a token, shows the secret once and fills the snippets', async () => {
    let body: Record<string, unknown> | undefined
    useHandlers({ onCreated: (value) => (body = value as Record<string, unknown>) })
    const user = userEvent.setup()
    renderScreen()

    await screen.findByText('MCP endpoint')
    await user.click(screen.getByRole('button', { name: /New token/ }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('New MCP token')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('arch:propose')).toBeChecked()

    await user.click(within(dialog).getByText(/Disable specific tools/))
    await user.click(await within(dialog).findByRole('checkbox', { name: 'propose_changes' }))

    await user.click(within(dialog).getByRole('button', { name: 'Create token' }))

    expect(await within(dialog).findByText(SECRET)).toBeInTheDocument()
    expect(body).toMatchObject({
      kind: 'mcp',
      scopes: ['arch:read', 'arch:propose', 'evidence:read'],
      disabledTools: ['propose_changes'],
    })

    await user.click(within(dialog).getByRole('button', { name: /saved it/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getAllByText(new RegExp(SECRET)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/oct_…/)).not.toBeInTheDocument()
  })

  it('lists tokens and revokes one after confirming', async () => {
    let revoked = false
    useHandlers({ onRevoked: () => (revoked = true) })
    const user = userEvent.setup()
    renderScreen()

    await user.click(await screen.findByRole('tab', { name: /API tokens/ }))
    expect(await screen.findByText('claude-code')).toBeInTheDocument()
    expect(screen.getByText('old-agent')).toBeInTheDocument()
    expect(screen.getByText('Revoked')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Revoke' }))
    expect(await screen.findByText(/Revoke “claude-code”/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Revoke token' }))
    await waitFor(() => expect(revoked).toBe(true))
  })

  it('lets an engineer create a token but hides the audit tab', async () => {
    useHandlers()
    renderScreen()
    expect(await screen.findByRole('button', { name: /New token/ })).toBeEnabled()
    expect(screen.queryByRole('tab', { name: /Audit/ })).not.toBeInTheDocument()
  })

  it('disables token creation for a viewer', async () => {
    useSession.setState({ role: 'viewer' })
    useHandlers()
    renderScreen()
    expect(await screen.findByRole('button', { name: /New token/ })).toBeDisabled()
    expect(screen.queryByRole('tab', { name: /Audit/ })).not.toBeInTheDocument()
  })
})

import { BookOpen, Copy, Plus, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CodeBlock } from '@/components/data'
import { RoleGate } from '@/components/status'
import type { McpClientOut, McpSetupOut } from '@/shared/api/sdk'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import { fillSnippet, isLocalEndpoint } from '../lib/snippets'
import { TokenDialog } from './TokenDialog'

/**
 * "Connect an agent": the endpoint, the scopes and one copyable recipe per client. A freshly
 * created token lives in component state only (never in a query cache) and fills every snippet.
 */
export function ConnectPanel({ org, setup }: { org: string; setup: McpSetupOut }) {
  const [active, setActive] = useState(setup.clients[0]?.key ?? '')
  const [issued, setIssued] = useState<{ secret: string; name: string } | null>(null)
  const [creating, setCreating] = useState(false)
  const client = setup.clients.find((item) => item.key === active) ?? setup.clients[0]
  const local = isLocalEndpoint(setup.endpointUrl)

  const copyEndpoint = () => {
    void navigator.clipboard.writeText(setup.endpointUrl).then(
      () => toast.success('Endpoint copied'),
      () => toast.error('The browser blocked the clipboard'),
    )
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-md font-medium">MCP endpoint</h2>
            <p className="text-ink-3 text-sm">
              Streamable HTTP · bearer token · {setup.protocolVersions[0]} and legacy handshakes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">streamable-http</Badge>
            <Badge variant="outline">bearer</Badge>
            <Button variant="outline" size="sm" onClick={copyEndpoint}>
              <Copy /> Copy URL
            </Button>
            <RoleGate action="connect">
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus /> New token
              </Button>
            </RoleGate>
          </div>
        </div>
        <CodeBlock code={setup.endpointUrl} maxHeight={64} />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-ink-3 text-xs">Scopes:</span>
          {setup.scopes.map((scope) => (
            <Badge key={scope.value} variant="secondary" className="font-mono" title={scope.description}>
              {scope.value}
            </Badge>
          ))}
        </div>
        {local && (
          <p className="text-ink-2 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2.5 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
            <span>
              This is a local URL. CLI and IDE agents can use it, but Claude&apos;s hosted connector
              needs a public HTTPS URL on port 443 — see the tunnel runbook (
              <span className="font-mono text-xs">docs/mcp/tunnel.md</span>).
            </span>
          </p>
        )}
      </section>

      {issued && (
        <section className="space-y-2 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-md font-medium">Token created: {issued.name}</h2>
              <p className="text-ink-3 text-sm">
                Shown once. The snippets below use it until you hide it or leave this page.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setIssued(null)}>
              Hide token
            </Button>
          </div>
          <CodeBlock code={issued.secret} maxHeight={72} />
        </section>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="text-md font-medium">Connect a client</h2>
          <p className="text-ink-3 text-sm">
            The token is a credential for one agent. Create a separate token per person or platform
            so you can revoke one without breaking the others.
          </p>
        </div>
        <Tabs value={client?.key ?? ''} onValueChange={setActive}>
          <TabsList variant="line" className="flex-wrap">
            {setup.clients.map((item) => (
              <TabsTrigger key={item.key} value={item.key}>
                {item.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {client && (
          <ClientGuide
            client={client}
            endpoint={setup.endpointUrl}
            secret={issued?.secret ?? null}
            onNeedToken={() => setCreating(true)}
          />
        )}
      </section>

      <TokenDialog
        open={creating}
        onOpenChange={setCreating}
        org={org}
        clientName={client?.name ?? 'Agent'}
        scopes={setup.scopes}
        defaultScopes={setup.defaultScopes}
        onCreated={(secret, name) => setIssued({ secret, name })}
      />
    </div>
  )
}

function ClientGuide({
  client,
  endpoint,
  secret,
  onNeedToken,
}: {
  client: McpClientOut
  endpoint: string
  secret: string | null
  onNeedToken: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-medium">{client.name}</h3>
          <Badge variant="secondary">{client.kind}</Badge>
        </div>
        <p className="text-ink-3 text-sm">{client.summary}</p>
      </div>

      {client.snippets.map((snippet) => (
        <div key={snippet.label} className="space-y-1.5">
          <p className="text-ink-2 text-xs font-medium">{snippet.label}</p>
          <CodeBlock code={fillSnippet(snippet.code, endpoint, secret)} />
        </div>
      ))}

      {!secret && (
        <div className="text-ink-3 flex flex-wrap items-center gap-2 text-sm">
          <span>
            The commands show <span className="font-mono text-xs">oct_…</span> until you create a
            token.
          </span>
          <RoleGate action="connect">
            <Button variant="outline" size="sm" onClick={onNeedToken}>
              <Plus /> Create token
            </Button>
          </RoleGate>
        </div>
      )}

      {client.notes.length > 0 && (
        <ul className="text-ink-3 list-disc space-y-1 pl-5 text-sm">
          {client.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <p className="text-ink-3 flex items-center gap-1.5 text-xs">
        <BookOpen className="size-3.5" aria-hidden />
        Setup guide: <span className="font-mono">{client.docsPath}</span>
      </p>
    </div>
  )
}

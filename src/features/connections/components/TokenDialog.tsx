import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { CodeBlock } from '@/components/data'
import type { McpScopeOut, Scope, TokenCreatedOut } from '@/shared/api/sdk'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

import { useCreateMcpToken } from '../api/mutations'
import { mcpToolsQuery } from '../api/queries'

const EXPIRY = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'never', label: 'No expiry' },
] as const
type Expiry = (typeof EXPIRY)[number]['value']

const DAY_MS = 86_400_000

/**
 * Create a personal MCP token. The secret is shown once; the panel keeps it in memory so the
 * snippets fill in immediately. Closing the dialog discards the form (and the secret) for good.
 */
export function TokenDialog({
  open,
  onOpenChange,
  org,
  clientName,
  scopes,
  defaultScopes,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  org: string
  clientName: string
  scopes: McpScopeOut[]
  defaultScopes: string[]
  onCreated: (secret: string, name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Mounted only while open: every open starts from a clean form. */}
        {open && (
          <CreateTokenForm
            org={org}
            clientName={clientName}
            scopes={scopes}
            defaultScopes={defaultScopes}
            onCreated={onCreated}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function CreateTokenForm({
  org,
  clientName,
  scopes,
  defaultScopes,
  onCreated,
  onDone,
}: {
  org: string
  clientName: string
  scopes: McpScopeOut[]
  defaultScopes: string[]
  onCreated: (secret: string, name: string) => void
  onDone: () => void
}) {
  const [name, setName] = useState(clientName.slice(0, 80))
  const [selected, setSelected] = useState<string[]>(defaultScopes)
  const [disabled, setDisabled] = useState<string[]>([])
  const [expiry, setExpiry] = useState<Expiry>('90')
  const tools = useQuery(mcpToolsQuery())
  const [issued, setIssued] = useState<TokenCreatedOut | null>(null)
  const create = useCreateMcpToken(org)

  if (issued) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Token created</DialogTitle>
          <DialogDescription>
            Copy it now — the secret is shown once. The connection snippets already use it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <CodeBlock code={issued.secret} maxHeight={72} />
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">mcp</Badge>
            {issued.scopes.map((scope) => (
              <Badge key={scope} variant="secondary">
                {scope}
              </Badge>
            ))}
          </div>
          <p className="text-ink-3 text-sm">
            “{issued.name}” can be revoked later from the API tokens tab. It cannot be read again.
          </p>
        </div>
        <DialogFooter>
          <Button onClick={onDone}>I&apos;ve saved it</Button>
        </DialogFooter>
      </>
    )
  }

  const toggle = (value: string) =>
    setSelected((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    )
  const toggleDisabled = (name: string) =>
    setDisabled((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name],
    )

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        create.mutate(
          {
            name: name.trim(),
            kind: 'mcp',
            scopes: selected as Scope[],
            disabledTools: disabled,
            expiresAt:
              expiry === 'never'
                ? undefined
                : new Date(Date.now() + Number(expiry) * DAY_MS).toISOString(),
          },
          {
            onSuccess: (token) => {
              setIssued(token)
              onCreated(token.secret, token.name)
            },
          },
        )
      }}
    >
      <DialogHeader>
        <DialogTitle>New MCP token</DialogTitle>
        <DialogDescription>
          A personal credential for one agent or platform. Scopes are capped by your role, and the
          token only sees this organization.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="token-name">Name</Label>
        <Input
          id="token-name"
          required
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="claude-code on my laptop"
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Scopes</legend>
        {scopes.map((scope) => {
          const disabled = scope.value === 'proofs:request'
          return (
            <div key={scope.value} className="flex items-start gap-2.5">
              <Checkbox
                id={`scope-${scope.value}`}
                checked={selected.includes(scope.value)}
                disabled={disabled || create.isPending}
                onCheckedChange={() => toggle(scope.value)}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <Label htmlFor={`scope-${scope.value}`} className="font-mono text-xs">
                  {scope.value}
                </Label>
                <p className="text-ink-3 text-xs">
                  {scope.description}
                  {disabled && ' (not available yet)'}
                </p>
              </div>
            </div>
          )
        })}
      </fieldset>

      <details className="rounded-md border">
        <summary className="text-ink-2 cursor-pointer px-3 py-2 text-sm font-medium">
          Disable specific tools{disabled.length > 0 ? ` (${disabled.length})` : ''}
        </summary>
        <div className="max-h-44 space-y-1.5 overflow-auto px-3 pb-3">
          {tools.isPending && <p className="text-ink-3 text-xs">Loading tools…</p>}
          {tools.isError && <p className="text-ink-3 text-xs">The tool list is unavailable.</p>}
          {(tools.data ?? []).map((tool) => (
            <label key={tool.name} className="flex items-center gap-2 text-xs">
              <Checkbox
                aria-label={tool.name}
                checked={disabled.includes(tool.name)}
                disabled={create.isPending}
                onCheckedChange={() => toggleDisabled(tool.name)}
              />
              <span className="font-mono">{tool.name}</span>
            </label>
          ))}
          <p className="text-ink-3 pt-1 text-xs">
            A disabled tool disappears from <span className="font-mono">tools/list</span> and calls
            are refused with a policy error.
          </p>
        </div>
      </details>

      <div className="space-y-1.5">
        <Label htmlFor="token-expiry">Expires</Label>
        <Select value={expiry} onValueChange={(value) => setExpiry(value as Expiry)}>
          <SelectTrigger id="token-expiry" size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPIRY.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={name.trim().length < 2 || create.isPending}>
          {create.isPending ? 'Creating…' : 'Create token'}
        </Button>
      </DialogFooter>
    </form>
  )
}

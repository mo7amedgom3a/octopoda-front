import { useQuery } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { useState } from 'react'

import { RelativeTime } from '@/components/data'
import { ConfirmDialog, EmptyState, PageStates } from '@/components/feedback'
import type { TokenOut } from '@/shared/api/sdk'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table'

import { useRevokeMcpToken } from '../api/mutations'
import { orgTokensQuery } from '../api/queries'

function statusOf(token: TokenOut): {
  label: string
  variant: 'outline' | 'secondary' | 'destructive'
} {
  if (token.revokedAt) return { label: 'Revoked', variant: 'secondary' }
  if (token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now()) {
    return { label: 'Expired', variant: 'secondary' }
  }
  return { label: 'Active', variant: 'outline' }
}

/**
 * The organization's MCP/API tokens (admins) or the tokens you created (everyone else). Revoking is
 * immediate; agents holding the token get a 401 on their next call.
 */
export function TokenTable({ org }: { org: string }) {
  const query = useQuery(orgTokensQuery(org))
  const revoke = useRevokeMcpToken(org)
  const [pending, setPending] = useState<TokenOut | null>(null)

  return (
    <>
      <PageStates
        query={query}
        what="these tokens"
        isEmpty={(tokens) => tokens.length === 0}
        empty={
          <EmptyState
            icon={KeyRound}
            title="No API tokens yet"
            description="Create one from the Connections tab. Before OAuth, a token is how an external agent authenticates."
          />
        }
      >
        {(tokens) => (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Scopes</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Last used</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-0" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {tokens.map((token) => {
                  const status = statusOf(token)
                  return (
                    <TableRow key={token.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{token.name}</span>
                          <Badge variant="secondary">{token.kind}</Badge>
                        </div>
                        <span className="text-ink-3 font-mono text-2xs">{token.tokenPrefix}…</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex max-w-64 flex-wrap gap-1">
                          {token.scopes.map((scope) => (
                            <Badge key={scope} variant="outline" className="font-mono text-2xs">
                              {scope}
                            </Badge>
                          ))}
                          {(token.disabledTools ?? []).map((tool) => (
                            <Badge key={tool} variant="destructive" className="font-mono text-2xs">
                              − {tool}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-ink-3 whitespace-nowrap">
                        <RelativeTime value={token.createdAt} />
                      </TableCell>
                      <TableCell className="text-ink-3 whitespace-nowrap">
                        {token.lastUsedAt ? <RelativeTime value={token.lastUsedAt} /> : 'Never'}
                      </TableCell>
                      <TableCell className="text-ink-3 whitespace-nowrap">
                        {token.expiresAt ? <RelativeTime value={token.expiresAt} /> : 'Never'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {!token.revokedAt && (
                          <Button variant="ghost" size="sm" onClick={() => setPending(token)}>
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </PageStates>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Revoke “${pending?.name ?? 'token'}”?`}
        description="Agents using this token stop working immediately. This cannot be undone, but you can create a new token afterwards."
        confirmLabel="Revoke token"
        onConfirm={() => {
          if (pending) revoke.mutate(pending.id)
          setPending(null)
        }}
      />
    </>
  )
}

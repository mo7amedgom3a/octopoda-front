import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ExternalLink, KeyRound, Plug, ScrollText } from 'lucide-react'

import { ErrorState, ListSkeleton } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { usePermission } from '@/shared/auth/permissions'
import { Button } from '@/shared/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import { mcpSetupQuery } from '../api/queries'
import { ConnectPanel } from './ConnectPanel'
import { TokenTable } from './TokenTable'

/**
 * Organization settings (M-FE-15): connect an external agent, manage MCP/API tokens and reach the
 * org audit log. Admins see every token; engineers see the ones they created (server-enforced).
 */
export function ConnectionsScreen({ org }: { org: string }) {
  const canAudit = usePermission('audit')
  const setup = useQuery(mcpSetupQuery())

  return (
    <Page
      title="Settings"
      description="Connect agents, manage API tokens and review the audit trail."
    >
      <Tabs defaultValue="connections" className="gap-6">
        <TabsList variant="line">
          <TabsTrigger value="connections">
            <Plug /> Connections
          </TabsTrigger>
          <TabsTrigger value="tokens">
            <KeyRound /> API tokens
          </TabsTrigger>
          {canAudit && (
            <TabsTrigger value="audit">
              <ScrollText /> Audit
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="connections">
          {setup.isPending ? (
            <ListSkeleton rows={6} />
          ) : setup.isError ? (
            <ErrorState error={setup.error} onRetry={() => void setup.refetch()} />
          ) : (
            <ConnectPanel org={org} setup={setup.data} />
          )}
        </TabsContent>

        <TabsContent value="tokens">
          <PageSection
            title="API tokens"
            actions={
              <span className="text-ink-3 text-sm">
                Org-wide tokens need an admin; you can always create your own MCP token in
                Connections.
              </span>
            }
          >
            <TokenTable org={org} />
          </PageSection>
        </TabsContent>

        {canAudit && (
          <TabsContent value="audit">
            <PageSection title="Audit log">
              <div className="space-y-3">
                <p className="text-ink-3 text-sm">
                  Every MCP tool call, proposal, scan, token change and agent run is appended to the
                  organization audit log. Filter by actor, action or project on the Activity page.
                </p>
                <Button asChild variant="outline">
                  <Link to="/activity">
                    Open the audit log <ExternalLink />
                  </Link>
                </Button>
              </div>
            </PageSection>
          </TabsContent>
        )}
      </Tabs>
    </Page>
  )
}

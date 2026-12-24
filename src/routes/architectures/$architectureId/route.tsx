import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Outlet, useRouterState } from '@tanstack/react-router'

import { StudioLayout } from '@/components/layout'
import { AgentPanel, useAgentStream } from '@/features/agent'
import { StudioHeader, StudioPanel } from '@/features/architecture-canvas'
import { GraphConflictBanner } from '@/features/change-sets'
import {
  ProposalsPanel,
  proposalsQuery,
  useOpenProposalId,
  useProposalAlerts,
} from '@/features/proposals'
import { OwnCodeDialog } from '@/features/git'
import { useFollowScans } from '@/features/evidence'
import { QuickCommands, SandboxControls, StartSandbox, useSandboxShells } from '@/features/sandbox'
import { DockToggle, TerminalDock } from '@/features/terminal'
import { useGraphSync } from '@/services/graph-sync'

export const Route = createFileRoute('/architectures/$architectureId')({
  component: function ArchitectureStudio() {
    const { architectureId } = Route.useParams()
    const live = useGraphSync(architectureId)
    useAgentStream(architectureId)
    useProposalAlerts(architectureId)
    useSandboxShells(architectureId)
    useFollowScans(architectureId)
    const reviewing = useOpenProposalId()
    const proposals = useQuery(proposalsQuery(architectureId))
    const openProposals = proposals.data?.filter((p) => p.status === 'open').length ?? 0
    const pathname = useRouterState({ select: (state) => state.location.pathname })
    // The /agent page is the chat (no second copy in the side panel); dashboards and the terminal
    // want the width.
    const hidePanel = /\/(agent|overview|cost|terminal)\/?$/.test(pathname)
    // The Terminal page is the dock at full height: same component, so shells keep running.
    const terminalPage = /\/terminal\/?$/.test(pathname)
    return (
      <StudioLayout
        header={
          <StudioHeader
            arcId={architectureId}
            live={live}
            actions={terminalPage ? undefined : <DockToggle arcId={architectureId} />}
          />
        }
        drawer={
          <TerminalDock
            arcId={architectureId}
            variant={terminalPage ? 'page' : 'drawer'}
            actions={<SandboxControls arcId={architectureId} />}
            emptyAction={<StartSandbox arcId={architectureId} />}
            shellBar={(tab) => <QuickCommands tab={tab} />}
          />
        }
        fill={terminalPage}
        panel={
          hidePanel ? undefined : (
            <StudioPanel
              arcId={architectureId}
              agent={<AgentPanel arcId={architectureId} />}
              proposals={<ProposalsPanel arcId={architectureId} />}
              reviewing={Boolean(reviewing)}
              openProposals={openProposals}
            />
          )
        }
      >
        <div className="flex h-full min-h-0 flex-col">
          <OwnCodeDialog arcId={architectureId} />
          <div className="absolute inset-x-3 top-12 z-20 empty:hidden">
            <GraphConflictBanner />
          </div>
          <div className="min-h-0 flex-1">
            <Outlet />
          </div>
        </div>
      </StudioLayout>
    )
  },
})

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, useRouterState } from '@tanstack/react-router'
import {
  Bot,
  Code2,
  FileUp,
  GitPullRequestArrow,
  History,
  Network,
  ShieldCheck,
  Workflow,
} from 'lucide-react'

import { RailItem, StudioLayout } from '@/components/layout'
import { AgentPanel, useAgentStream } from '@/features/agent'
import { StudioHeader, StudioPanel } from '@/features/architecture-canvas'
import { GraphConflictBanner } from '@/features/change-sets'
import {
  ProposalsPanel,
  proposalsQuery,
  useOpenProposalId,
  useProposalAlerts,
} from '@/features/proposals'
import { useGraphSync } from '@/services/graph-sync'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { TerraformIcon } from '@/features/versions'

const RAIL = [
  { to: '/architectures/$architectureId', label: 'Canvas', icon: Workflow, exact: true },
  { to: '/architectures/$architectureId/code', label: '.octo', icon: Code2 },
  { to: '/architectures/$architectureId/terraform', label: 'Terraform', icon: TerraformIcon },
  { to: '/architectures/$architectureId/proposals', label: 'Proposals', icon: GitPullRequestArrow },
  { to: '/architectures/$architectureId/versions', label: 'Versions', icon: History },
  { to: '/architectures/$architectureId/evidence', label: 'Evidence', icon: ShieldCheck },
  { to: '/architectures/$architectureId/imports', label: 'Imports', icon: FileUp },
  { to: '/architectures/$architectureId/sync-health', label: 'Sync health', icon: Network },
  { to: '/architectures/$architectureId/agent', label: 'Agent', icon: Bot },
] as const

export const Route = createFileRoute('/architectures/$architectureId')({
  component: function ArchitectureStudio() {
    const { architectureId } = Route.useParams()
    const live = useGraphSync(architectureId)
    useAgentStream(architectureId)
    useProposalAlerts(architectureId)
    const reviewing = useOpenProposalId()
    const proposals = useQuery(proposalsQuery(architectureId))
    const openProposals = proposals.data?.filter((p) => p.status === 'open').length ?? 0
    // The /agent page is the chat: no second copy of it in the side panel.
    const onAgentPage = useRouterState({
      select: (state) => state.location.pathname.endsWith('/agent'),
    })
    return (
      <StudioLayout
        header={<StudioHeader arcId={architectureId} live={live} />}
        rail={RAIL.map((item) => (
          <Tooltip key={item.to}>
            <TooltipTrigger asChild>
              <Link
                to={item.to}
                params={{ architectureId }}
                activeOptions={{ exact: 'exact' in item }}
                aria-label={item.label}
              >
                {({ isActive }) => (
                  <RailItem icon={item.icon} label={item.label} active={isActive} />
                )}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        ))}
        panel={
          onAgentPage ? undefined : (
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

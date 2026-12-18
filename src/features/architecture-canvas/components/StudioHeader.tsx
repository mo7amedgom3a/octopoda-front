import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PanelRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { StatusBadge } from '@/components/status'
import { projectQuery, syncHealthQuery } from '@/features/workspace'
import type { SocketStatus } from '@/shared/api/ws-client'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { useGraphStore } from '@/stores/graph'
import { useUiPrefs } from '@/stores/ui-prefs.store'

import { architectureQuery } from '../api/queries'

const LIVE: Record<SocketStatus, { label: string; dot: string }> = {
  open: { label: 'Live', dot: 'bg-sync-healthy' },
  connecting: { label: 'Connecting…', dot: 'bg-sync-idle' },
  reconnecting: { label: 'Reconnecting…', dot: 'bg-sync-degraded' },
  closed: { label: 'Offline', dot: 'bg-sync-error' },
}

/** Breadcrumb (project / architecture) · revision · sync chip · live status · panel toggle (README §7). */
export function StudioHeader({
  arcId,
  live,
  actions,
}: {
  arcId: string
  live: SocketStatus | undefined
  /** Extra header buttons from other features (the terminal toggle), before the panel toggle. */
  actions?: ReactNode
}) {
  const arc = useQuery(architectureQuery(arcId))
  const health = useQuery({
    ...syncHealthQuery(arc.data?.projectId ?? ''),
    enabled: Boolean(arc.data),
    retry: false,
  })
  const project = useQuery({
    ...projectQuery(arc.data?.projectId ?? ''),
    enabled: Boolean(arc.data),
  })
  const revision = useGraphStore((s) => s.committed?.revision)
  const panelOpen = useUiPrefs((s) => s.inspectorOpen)
  const setPanelOpen = useUiPrefs((s) => s.setInspectorOpen)
  const status = LIVE[live ?? 'connecting']
  return (
    <>
      {arc.data && (
        <Link
          to="/projects/$projectId"
          params={{ projectId: arc.data.projectId }}
          className="text-ink-3 hover:text-ink max-w-48 truncate"
        >
          {project.data?.name ?? 'Project'}
        </Link>
      )}
      <span className="text-ink-4">/</span>
      <h1 className="truncate font-medium">{arc.data?.name ?? '…'}</h1>
      {arc.data && (
        <Badge variant="outline" className="font-mono">
          {arc.data.region} · {arc.data.environment}
        </Badge>
      )}
      {revision !== undefined && (
        <span className="text-2xs text-ink-3 tabular font-mono">rev {revision}</span>
      )}
      <div className="ml-auto flex items-center gap-2">
        {health.data && (
          <Link
            to="/architectures/$architectureId/sync-health"
            params={{ architectureId: arcId }}
            aria-label={`Sync health: ${health.data.status}`}
            data-testid="sync-chip"
            className="rounded-full focus-visible:ring-2 focus-visible:outline-none"
          >
            <StatusBadge kind="sync" value={health.data.status} />
          </Link>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className="text-2xs text-ink-3 flex items-center gap-1.5"
              role="status"
              aria-label={status.label}
            >
              <span className={cn('size-1.5 rounded-full', status.dot)} />
              {live !== 'open' && status.label}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {live === 'open' ? 'Changes from others appear live' : status.label}
          </TooltipContent>
        </Tooltip>
        {actions}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={panelOpen ? 'Hide panel' : 'Show panel'}
          aria-pressed={panelOpen}
          onClick={() => setPanelOpen(!panelOpen)}
        >
          <PanelRight />
        </Button>
      </div>
    </>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link, useRouterState } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { useHotkeys } from 'react-hotkeys-hook'

import {
  Sidebar,
  SidebarGroup,
  SidebarItem,
  useSidebarCollapsed,
  Wordmark,
} from '@/components/layout'
import { architectureQuery } from '@/features/architecture-canvas'
import { needsAttention, syncStateQuery } from '@/features/git'
import { proposalsQuery } from '@/features/proposals'
import { TerraformIcon } from '@/features/versions'
import { OrgSwitcher, projectQuery, UserMenu } from '@/features/workspace'
import { usePermission, type Action } from '@/shared/auth/permissions'
import { Badge } from '@/shared/ui/badge'
import { useSession } from '@/stores/session.store'
import { useUiPrefs } from '@/stores/ui-prefs.store'

import {
  architectureIdFromPath,
  architectureNav,
  isCanvasPath,
  ORG_NAV,
  type NavBadge,
  type NavGroup,
} from '../lib/nav'

const ARC_NAV = architectureNav(TerraformIcon)

/**
 * The one app sidebar. Outside an architecture it lists org sections; inside one it lists that
 * architecture's pages. It collapses to icons on canvas routes unless the person expands it (⌘B).
 */
export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const arcId = architectureIdFromPath(pathname)
  const onCanvas = isCanvasPath(pathname)
  const collapsed = useUiPrefs((s) => (onCanvas ? s.canvasSidebarCollapsed : s.sidebarCollapsed))
  const setCollapsed = useUiPrefs((s) => s.setSidebarCollapsed)
  const toggle = () => setCollapsed(!collapsed, onCanvas)
  // Works in inputs too: the canvas palette's search box has focus on load.
  useHotkeys('mod+b', toggle, {
    preventDefault: true,
    enableOnFormTags: true,
    enableOnContentEditable: true,
  })

  return (
    <Sidebar collapsed={collapsed} onToggle={toggle} header={<Wordmark />} footer={<Account />}>
      {arcId ? <ArchitectureSections arcId={arcId} /> : <OrgSections />}
    </Sidebar>
  )
}

function OrgSections() {
  const collapsed = useSidebarCollapsed()
  const org = useSession((s) => s.org)
  return (
    <>
      {!collapsed && (
        <div className="px-2">
          <OrgSwitcher />
        </div>
      )}
      <Groups groups={ORG_NAV} params={{ org: org?.slug ?? '' }} />
    </>
  )
}

function ArchitectureSections({ arcId }: { arcId: string }) {
  const collapsed = useSidebarCollapsed()
  const arc = useQuery(architectureQuery(arcId))
  const project = useQuery({
    ...projectQuery(arc.data?.projectId ?? ''),
    enabled: Boolean(arc.data),
  })
  const proposals = useQuery(proposalsQuery(arcId))
  const openProposals = proposals.data?.filter((p) => p.status === 'open').length ?? 0
  const gitState = useQuery(syncStateQuery(arcId))
  const gitAttention = needsAttention(gitState.data) ? 1 : 0
  return (
    <>
      {collapsed ? (
        arc.data && (
          <SidebarGroup>
            <Link
              to="/projects/$projectId"
              params={{ projectId: arc.data.projectId }}
              aria-label="Back to project"
            >
              <SidebarItem icon={ChevronLeft} label={project.data?.name ?? 'Project'} />
            </Link>
          </SidebarGroup>
        )
      ) : (
        <div className="flex flex-col gap-1 px-4">
          {arc.data && (
            <Link
              to="/projects/$projectId"
              params={{ projectId: arc.data.projectId }}
              className="text-ink-3 hover:text-ink -ml-1 flex items-center gap-0.5 text-xs"
            >
              <ChevronLeft className="size-3.5" />
              <span className="truncate">{project.data?.name ?? 'Project'}</span>
            </Link>
          )}
          <div className="truncate font-medium">{arc.data?.name ?? '…'}</div>
          {arc.data && (
            <div className="flex gap-1">
              <Badge variant="outline" className="font-mono">
                {arc.data.region}
              </Badge>
              <Badge variant="outline">{arc.data.environment}</Badge>
            </div>
          )}
        </div>
      )}
      <Groups
        groups={ARC_NAV}
        params={{ architectureId: arcId }}
        counts={{ openProposals, gitAttention }}
      />
    </>
  )
}

function Groups({
  groups,
  params,
  counts = {},
}: {
  groups: NavGroup[]
  params: Record<string, string>
  counts?: Partial<Record<NavBadge, number>>
}) {
  return groups.map((group, i) => (
    <SidebarGroup key={group.label ?? i} label={group.label}>
      {group.items.map((item) => (
        <Gated key={item.to} requires={item.requires}>
          <Link
            // Paths come from a config table, so they are plain strings here.
            to={item.to as never}
            params={params as never}
            activeOptions={{ exact: Boolean(item.exact) }}
            aria-label={item.label}
            className="rounded-sm focus-visible:outline-2"
          >
            {({ isActive }: { isActive: boolean }) => (
              <SidebarItem
                icon={item.icon}
                label={item.label}
                active={isActive}
                count={item.badge ? counts[item.badge] : undefined}
              />
            )}
          </Link>
        </Gated>
      ))}
    </SidebarGroup>
  ))
}

function Gated({ requires, children }: { requires?: Action; children: React.ReactNode }) {
  const allowed = usePermission(requires ?? 'read')
  return allowed ? children : null
}

function Account() {
  const collapsed = useSidebarCollapsed()
  const email = useSession((s) => s.email)
  const role = useSession((s) => s.role)
  return (
    <>
      <UserMenu />
      {!collapsed && email && (
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-xs">{email}</div>
          {role && <div className="text-2xs text-ink-3 capitalize">{role}</div>}
        </div>
      )}
    </>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link, useRouterState } from '@tanstack/react-router'
import { Fragment, type ReactNode } from 'react'

import { projectQuery } from '@/features/workspace'
import { useSession } from '@/stores/session.store'

import { architectureIdFromPath } from '../lib/nav'

const PAGE: Record<string, string> = {
  '/': 'Overview',
  '/projects': 'Projects',
  '/architectures': 'Architectures',
  '/cost': 'Cost',
  '/security': 'Security',
  '/activity': 'Activity',
}

/**
 * Header trail for org pages: Org / Page (/ Project). Inside an architecture the studio header
 * takes the bar instead, so this renders nothing there.
 */
export function Breadcrumbs() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const org = useSession((s) => s.org)
  const projectId = /^\/projects\/([^/]+)/.exec(pathname)?.[1]
  const project = useQuery({ ...projectQuery(projectId ?? ''), enabled: Boolean(projectId) })
  if (architectureIdFromPath(pathname)) return null

  const trail: ReactNode[] = [
    <span key="org" className="text-ink-3">
      {org?.name}
    </span>,
  ]
  if (projectId) {
    trail.push(
      <Link key="projects" to="/projects" className="text-ink-3 hover:text-ink">
        Projects
      </Link>,
      <span key="p" className="truncate font-medium">
        {project.data?.name ?? '…'}
      </span>,
    )
  } else {
    const page =
      PAGE[pathname.replace(/\/$/, '') || '/'] ??
      (pathname.endsWith('/settings') ? 'Settings' : null)
    if (page)
      trail.push(
        <span key="page" className="font-medium">
          {page}
        </span>,
      )
  }
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
      {trail.map((node, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="text-ink-4">/</span>}
          {node}
        </Fragment>
      ))}
    </nav>
  )
}

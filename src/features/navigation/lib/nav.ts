import {
  GitBranch,
  Activity,
  Bot,
  Boxes,
  Code2,
  DollarSign,
  FileUp,
  FolderKanban,
  GitPullRequestArrow,
  History,
  LayoutTemplate,
  LayoutDashboard,
  Network,
  Settings,
  ShieldCheck,
  SquareTerminal,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentType } from 'react'

import type { Action } from '@/shared/auth/permissions'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon | ComponentType<{ className?: string }>
  /** Match the path exactly (the canvas is the studio index). */
  exact?: boolean
  /** Hide unless the person's role allows this action. */
  requires?: Action
  /** Show a count next to the label: open proposals, or a git sync that needs a person. */
  badge?: NavBadge
}

export type NavBadge = 'openProposals' | 'gitAttention'

export interface NavGroup {
  label?: string
  items: NavItem[]
}

/** Org-level sections: everything outside an architecture. */
export const ORG_NAV: NavGroup[] = [
  { items: [{ to: '/', label: 'Overview', icon: LayoutDashboard, exact: true }] },
  {
    label: 'Architectures',
    items: [
      { to: '/projects', label: 'Projects', icon: FolderKanban },
      { to: '/architectures', label: 'All architectures', icon: Boxes, exact: true },
      { to: '/templates', label: 'Templates', icon: LayoutTemplate },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/cost', label: 'Cost', icon: DollarSign },
      { to: '/security', label: 'Security', icon: ShieldCheck },
      { to: '/activity', label: 'Activity', icon: Activity, requires: 'audit' },
    ],
  },
  {
    label: 'Organization',
    items: [{ to: '/orgs/$org/settings', label: 'Settings', icon: Settings }],
  },
]

/**
 * Sections of one architecture. The Terraform icon comes from the versions feature, so callers
 * pass it in (keeps this file free of feature imports and easy to test).
 */
export function architectureNav(terraformIcon: NavItem['icon']): NavGroup[] {
  const base = '/architectures/$architectureId'
  return [
    { items: [{ to: `${base}/overview`, label: 'Overview', icon: LayoutDashboard }] },
    {
      label: 'Design',
      items: [
        { to: base, label: 'Canvas', icon: Workflow, exact: true },
        { to: `${base}/code`, label: '.octo', icon: Code2 },
        { to: `${base}/terraform`, label: 'Terraform', icon: terraformIcon },
      ],
    },
    {
      label: 'Review',
      items: [
        {
          to: `${base}/proposals`,
          label: 'Proposals',
          icon: GitPullRequestArrow,
          badge: 'openProposals',
        },
        { to: `${base}/versions`, label: 'Versions', icon: History },
      ],
    },
    {
      label: 'Quality',
      items: [
        { to: `${base}/evidence`, label: 'Security', icon: ShieldCheck },
        { to: `${base}/cost`, label: 'Cost', icon: DollarSign },
      ],
    },
    {
      label: 'Operations',
      items: [
        { to: `${base}/imports`, label: 'Imports', icon: FileUp },
        { to: `${base}/terminal`, label: 'Terminal', icon: SquareTerminal, requires: 'scan' },
        { to: `${base}/sync-health`, label: 'Sync health', icon: Network },
        { to: `${base}/git`, label: 'Git', icon: GitBranch, badge: 'gitAttention' },
        { to: `${base}/agent`, label: 'Agent', icon: Bot },
      ],
    },
  ]
}

/** The architecture id when the path is inside one, else null. */
export function architectureIdFromPath(pathname: string): string | null {
  const m = /^\/architectures\/([^/]+)/.exec(pathname)
  return m?.[1] ? decodeURIComponent(m[1]) : null
}

/** Canvas routes want the room: the sidebar collapses to icons there by default. */
export function isCanvasPath(pathname: string): boolean {
  return /^\/architectures\/[^/]+\/?(code)?\/?$/.test(pathname)
}

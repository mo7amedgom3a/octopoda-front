import { Link } from '@tanstack/react-router'
import { Boxes, FolderKanban } from 'lucide-react'

const navItems = [
  { to: '/', label: 'Projects', icon: FolderKanban },
  { to: '/architectures/$architectureId', label: 'Sample architecture', icon: Boxes },
] as const

export function Sidebar() {
  return (
    <nav className="flex flex-col gap-1 p-2 text-sm">
      {navItems.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          params={{ architectureId: 'sample' }}
          className="hover:bg-sidebar-accent flex items-center gap-2 rounded-md px-2 py-1.5"
          activeProps={{ className: 'bg-sidebar-accent font-medium' }}
          activeOptions={{ exact: to === '/' }}
        >
          <Icon className="size-4" />
          {label}
        </Link>
      ))}
    </nav>
  )
}

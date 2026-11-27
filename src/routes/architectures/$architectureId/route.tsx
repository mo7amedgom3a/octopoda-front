import { createFileRoute, Link, Outlet } from '@tanstack/react-router'

const tabs = [
  { to: '/architectures/$architectureId', label: 'Canvas' },
  { to: '/architectures/$architectureId/code', label: '.octo' },
  { to: '/architectures/$architectureId/versions', label: 'Versions' },
  { to: '/architectures/$architectureId/evidence', label: 'Evidence' },
  { to: '/architectures/$architectureId/sync-health', label: 'Sync Health' },
  { to: '/architectures/$architectureId/imports', label: 'Imports' },
  { to: '/architectures/$architectureId/agent', label: 'Agent' },
] as const

export const Route = createFileRoute('/architectures/$architectureId')({
  component: function ArchitectureLayout() {
    const { architectureId } = Route.useParams()
    return (
      <div className="flex h-full flex-col">
        <nav className="flex gap-1 border-b px-3 text-sm">
          {tabs.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              params={{ architectureId }}
              activeOptions={{ exact: true }}
              className="text-muted-foreground border-b-2 border-transparent px-2 py-2"
              activeProps={{ className: 'text-foreground border-foreground!' }}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <div className="min-h-0 flex-1">
          <Outlet />
        </div>
      </div>
    )
  },
})

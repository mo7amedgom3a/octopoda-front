import { createFileRoute } from '@tanstack/react-router'

import { ConnectionsScreen } from '@/features/connections'

export const Route = createFileRoute('/orgs/$org/settings')({
  component: function SettingsRoute() {
    const { org } = Route.useParams()
    return <ConnectionsScreen org={org} />
  },
})

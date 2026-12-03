import { createFileRoute } from '@tanstack/react-router'

import { OrgOverview } from '@/features/insights'

export const Route = createFileRoute('/')({
  component: OrgOverview,
})

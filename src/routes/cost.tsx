import { createFileRoute } from '@tanstack/react-router'

import { OrgCost } from '@/features/insights'

export const Route = createFileRoute('/cost')({ component: OrgCost })

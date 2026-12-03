import { createFileRoute } from '@tanstack/react-router'

import { OrgSecurity } from '@/features/insights'

export const Route = createFileRoute('/security')({ component: OrgSecurity })

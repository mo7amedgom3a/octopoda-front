import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'

import { request } from './http-client'

const HealthSchema = z.object({ status: z.string() })

export const healthQuery = queryOptions({
  queryKey: ['system', 'health'],
  queryFn: () => request('/health', HealthSchema),
  refetchInterval: 15_000,
  retry: false,
})

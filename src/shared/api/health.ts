import { queryOptions } from '@tanstack/react-query'

import { healthHealthGet, unwrap } from './sdk'

export const healthQuery = queryOptions({
  queryKey: ['system', 'health'],
  queryFn: () => unwrap(healthHealthGet({ throwOnError: true })),
  refetchInterval: 15_000,
  retry: false,
})

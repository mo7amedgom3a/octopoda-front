import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  componentRecordV1ArchitecturesArchitectureComponentsComponentUiGet,
  unwrap,
} from '@/shared/api/sdk'

import { componentRecordSchema } from './schema'

export const componentRecordQuery = (arcId: string, componentId: string) =>
  queryOptions({
    queryKey: keys.componentUi(arcId, componentId),
    queryFn: async () =>
      componentRecordSchema.parse(
        await unwrap(
          componentRecordV1ArchitecturesArchitectureComponentsComponentUiGet({
            path: { architecture: arcId, component: componentId },
            throwOnError: true,
          }),
        ),
      ),
  })

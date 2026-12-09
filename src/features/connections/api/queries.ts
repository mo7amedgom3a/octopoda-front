import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  listTokensV1OrgsOrgTokensGet,
  mcpManifestV1McpToolsGet,
  mcpSetupV1McpSetupGet,
  type TokenOut,
  unwrap,
} from '@/shared/api/sdk'

/** The absolute MCP endpoint and the per-client setup recipes (cached; it only changes on deploy). */
export const mcpSetupQuery = () =>
  queryOptions({
    queryKey: keys.mcpSetup(),
    queryFn: () => unwrap(mcpSetupV1McpSetupGet({ throwOnError: true })),
    staleTime: 60_000,
  })

/**
 * API tokens. Admins see the whole organization; everybody else sees only the tokens they created
 * (the server enforces it, the UI just renders what comes back).
 */
export const orgTokensQuery = (org: string, enabled = true) =>
  queryOptions({
    queryKey: keys.orgTokens(org),
    queryFn: async (): Promise<TokenOut[]> =>
      (await unwrap(listTokensV1OrgsOrgTokensGet({ path: { org }, throwOnError: true }))).data,
    enabled,
    staleTime: 5_000,
  })

export interface McpToolRow {
  name: string
  description: string
}

/** The names a token can switch off; the dialog only needs names and descriptions. */
export const mcpToolsQuery = (enabled = true) =>
  queryOptions({
    queryKey: keys.mcpTools(),
    queryFn: async (): Promise<McpToolRow[]> => {
      const manifest = await unwrap(mcpManifestV1McpToolsGet({ throwOnError: true }))
      return manifest.tools
        .map((tool) => ({
          name: String(tool.name ?? ''),
          description: String(tool.description ?? ''),
        }))
        .filter((tool) => tool.name.length > 0)
    },
    enabled,
    staleTime: 60_000,
  })

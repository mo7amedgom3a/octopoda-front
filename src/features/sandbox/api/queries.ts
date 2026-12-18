import { queryOptions } from '@tanstack/react-query'

import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import {
  getArchitectureWorkspaceV1ArchitecturesArchitectureWorkspaceGet,
  listWorkspacesV1ProjectsProjectWorkspacesGet,
  unwrap,
} from '@/shared/api/sdk'

import { TRANSITIONAL } from '../lib/sandbox'

/** The caller's live sandbox for an architecture, or null. Polls while it is changing state. */
export const sandboxQuery = (arcId: string) =>
  queryOptions({
    queryKey: keys.sandbox(arcId),
    queryFn: async () => {
      try {
        return await unwrap(
          getArchitectureWorkspaceV1ArchitecturesArchitectureWorkspaceGet({
            path: { architecture: arcId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.isNotFound) return null
        throw error
      }
    },
    refetchInterval: (query) => (TRANSITIONAL.has(query.state.data?.status ?? '') ? 2000 : 60_000),
  })

/** The project's workspaces, newest first. Polls while any of them is changing state. */
export const projectWorkspacesQuery = (projectId: string) =>
  queryOptions({
    queryKey: keys.workspaces(projectId),
    queryFn: async () =>
      (
        await unwrap(
          listWorkspacesV1ProjectsProjectWorkspacesGet({
            path: { project: projectId },
            throwOnError: true,
          }),
        )
      ).items,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((workspace) => TRANSITIONAL.has(workspace.status))
        ? 2000
        : 30_000,
  })

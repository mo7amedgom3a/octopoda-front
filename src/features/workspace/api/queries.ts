import { queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  getProjectV1ProjectsProjectGet,
  listArchitecturesV1ProjectsProjectArchitecturesGet,
  listProjectsV1OrgsOrgProjectsGet,
  projectSyncHealthV1ProjectsProjectSyncHealthGet,
  unwrap,
} from '@/shared/api/sdk'

export const projectsQuery = (org: string) =>
  queryOptions({
    queryKey: keys.projects(org),
    queryFn: async () =>
      (
        await unwrap(
          listProjectsV1OrgsOrgProjectsGet({
            path: { org },
            query: { limit: 100, includeArchived: true },
            throwOnError: true,
          }),
        )
      ).data,
  })

export const projectQuery = (projectId: string) =>
  queryOptions({
    queryKey: keys.project(projectId),
    queryFn: () =>
      unwrap(getProjectV1ProjectsProjectGet({ path: { project: projectId }, throwOnError: true })),
  })

export const architecturesQuery = (projectId: string) =>
  queryOptions({
    queryKey: keys.architectures(projectId),
    queryFn: async () =>
      (
        await unwrap(
          listArchitecturesV1ProjectsProjectArchitecturesGet({
            path: { project: projectId },
            query: { limit: 100, includeArchived: true },
            throwOnError: true,
          }),
        )
      ).data,
  })

export const syncHealthQuery = (projectId: string) =>
  queryOptions({
    queryKey: keys.syncHealth(projectId),
    queryFn: () =>
      unwrap(
        projectSyncHealthV1ProjectsProjectSyncHealthGet({
          path: { project: projectId },
          throwOnError: true,
        }),
      ),
  })

import { queryOptions } from '@tanstack/react-query'

import { isApiError } from '@/shared/api/errors'
import { keys } from '@/shared/api/keys'
import {
  getOnboardingV1ArchitecturesArchitectureGitOnboardingGet,
  getRepositoryV1ArchitecturesArchitectureGitRepositoryGet,
  getSyncStateV1ArchitecturesArchitectureGitStateGet,
  getSyncV1OrgsOrgGitSyncsSyncGet,
  installationRepositoriesV1OrgsOrgGitInstallationsInstallationRepositoriesGet,
  listInstallationsV1OrgsOrgGitInstallationsGet,
  listPullRequestsV1OrgsOrgGitPullRequestsGet,
  listSourcesV1GitSourcesGet,
  listSyncsV1ArchitecturesArchitectureGitSyncsGet,
  syncCommentV1OrgsOrgGitSyncsSyncCommentGet,
  unwrap,
} from '@/shared/api/sdk'

/** The bound repository, or `null` when the architecture has none (404 is not an error here). */
export const bindingQuery = (architectureId: string) =>
  queryOptions({
    queryKey: keys.gitBinding(architectureId),
    queryFn: async () => {
      try {
        return await unwrap(
          getRepositoryV1ArchitecturesArchitectureGitRepositoryGet({
            path: { architecture: architectureId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null
        throw error
      }
    },
  })

export const sourcesQuery = () =>
  queryOptions({
    queryKey: keys.gitSources(),
    queryFn: async () =>
      unwrap(listSourcesV1GitSourcesGet({ throwOnError: true })) as Promise<
        import('@/shared/api/sdk').SourcesOut
      >,
  })

export const syncsQuery = (architectureId: string) =>
  queryOptions({
    queryKey: keys.gitSyncs(architectureId),
    queryFn: async () =>
      (
        await unwrap(
          listSyncsV1ArchitecturesArchitectureGitSyncsGet({
            path: { architecture: architectureId },
            query: { limit: 25 },
            throwOnError: true,
          }),
        )
      ).data,
  })

export const syncQuery = (org: string, syncId: string) =>
  queryOptions({
    queryKey: keys.gitSync(syncId),
    queryFn: async () =>
      unwrap(
        getSyncV1OrgsOrgGitSyncsSyncGet({
          path: { org, sync: syncId },
          throwOnError: true,
        }),
      ),
    // A sync in flight: keep polling until it is terminal (the WS event also invalidates).
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'queued' || status === 'running' ? 1500 : false
    },
  })

export const commentQuery = (org: string, syncId: string) =>
  queryOptions({
    queryKey: keys.gitComment(syncId),
    queryFn: async () =>
      (
        await unwrap(
          syncCommentV1OrgsOrgGitSyncsSyncCommentGet({
            path: { org, sync: syncId },
            throwOnError: true,
          }),
        )
      ).markdown,
  })

export const installationsQuery = (org: string) =>
  queryOptions({
    queryKey: keys.gitInstallations(org),
    queryFn: async () =>
      (
        await unwrap(
          listInstallationsV1OrgsOrgGitInstallationsGet({
            path: { org },
            throwOnError: true,
          }),
        )
      ).data,
  })

export const installationReposQuery = (org: string, installation: string | null) =>
  queryOptions({
    queryKey: keys.gitInstallationRepos(org, installation ?? ''),
    queryFn: async () =>
      (
        await unwrap(
          installationRepositoriesV1OrgsOrgGitInstallationsInstallationRepositoriesGet({
            path: { org, installation: installation ?? '' },
            throwOnError: true,
          }),
        )
      ).data,
    enabled: Boolean(installation),
  })

export const pullRequestsQuery = (org: string) =>
  queryOptions({
    queryKey: keys.gitPullRequests(org),
    queryFn: async () =>
      (
        await unwrap(
          listPullRequestsV1OrgsOrgGitPullRequestsGet({
            path: { org },
            query: { limit: 50 },
            throwOnError: true,
          }),
        )
      ).data,
  })

/** Where the platform and the repository stand, or `null` when no repository is bound. */
export const syncStateQuery = (architectureId: string) =>
  queryOptions({
    queryKey: keys.gitState(architectureId),
    queryFn: async () => {
      try {
        return await unwrap(
          getSyncStateV1ArchitecturesArchitectureGitStateGet({
            path: { architecture: architectureId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null
        throw error
      }
    },
    staleTime: 15_000,
  })

/**
 * The latest onboarding, or `null` before the first one. Polls while it runs; a design waiting on
 * the person's choices is polled slowly (reading it is what carries it on once they answer).
 */
export const onboardingQuery = (architectureId: string) =>
  queryOptions({
    queryKey: keys.gitOnboarding(architectureId),
    queryFn: async () => {
      try {
        return await unwrap(
          getOnboardingV1ArchitecturesArchitectureGitOnboardingGet({
            path: { architecture: architectureId },
            throwOnError: true,
          }),
        )
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null
        throw error
      }
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'queued' || status === 'running') return 2000
      return status === 'waiting' ? 10_000 : false
    },
  })

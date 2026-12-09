import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import {
  connectRepositoryV1ArchitecturesArchitectureGitRepositoryPost,
  connectUrlV1ArchitecturesArchitectureGitConnectUrlPost,
  disconnectRepositoryV1ArchitecturesArchitectureGitRepositoryDelete,
  pushNowV1ArchitecturesArchitectureGitExportsPost,
  startOnboardingV1ArchitecturesArchitectureGitOnboardingPost,
  startSyncV1ArchitecturesArchitectureGitSyncsPost,
  unwrap,
  updateSyncSettingsV1ArchitecturesArchitectureGitRepositoryPatch,
} from '@/shared/api/sdk'
import type { AppModulesGitIntegrationApiSchemasConnectIn, SyncSettingsIn } from '@/shared/api/sdk'

/** The App install URL: the caller navigates to it (it is on github.com, not this origin). */
export function useConnectUrl(architectureId: string) {
  return useMutation({
    mutationFn: () =>
      unwrap(
        connectUrlV1ArchitecturesArchitectureGitConnectUrlPost({
          path: { architecture: architectureId },
          throwOnError: true,
        }),
      ),
  })
}

export function useBindRepository(architectureId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: AppModulesGitIntegrationApiSchemasConnectIn) =>
      unwrap(
        connectRepositoryV1ArchitecturesArchitectureGitRepositoryPost({
          path: { architecture: architectureId },
          body,
          throwOnError: true,
        }),
      ),
    onSuccess: (repository) => {
      qc.setQueryData(keys.gitBinding(architectureId), repository)
      void qc.invalidateQueries({ queryKey: keys.gitSyncs(architectureId) })
      void qc.invalidateQueries({ queryKey: keys.gitState(architectureId) })
    },
  })
}

export function useDisconnectRepository(architectureId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        disconnectRepositoryV1ArchitecturesArchitectureGitRepositoryDelete({
          path: { architecture: architectureId },
          throwOnError: true,
        }),
      ),
    onSuccess: () => {
      qc.setQueryData(keys.gitBinding(architectureId), null)
      qc.setQueryData(keys.gitState(architectureId), null)
      void qc.invalidateQueries({ queryKey: keys.gitSyncs(architectureId) })
    },
  })
}

/**
 * "Pull now" (202). One intent key per click; the same key replays the same sync rather than
 * starting a second scan.
 */
export function useStartSync(architectureId: string) {
  const intent = useIntentKey()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        startSyncV1ArchitecturesArchitectureGitSyncsPost({
          path: { architecture: architectureId },
          headers: intent.headers(),
          body: {},
          throwOnError: true,
        }),
      ),
    onSuccess: (sync) => {
      intent.reset()
      qc.setQueryData(keys.gitSync(sync.id), sync)
      void qc.invalidateQueries({ queryKey: keys.gitSyncs(architectureId) })
    },
  })
}

/**
 * Understand the bound repository: import its Terraform or design from it, then assess (202).
 * One intent key per click; while an onboarding runs the server returns that one.
 */
export function useStartOnboarding(architectureId: string) {
  const intent = useIntentKey()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        startOnboardingV1ArchitecturesArchitectureGitOnboardingPost({
          path: { architecture: architectureId },
          headers: intent.headers(),
          throwOnError: true,
        }),
      ),
    onSuccess: (onboarding) => {
      intent.reset()
      qc.setQueryData(keys.gitOnboarding(architectureId), onboarding)
    },
  })
}

/** Auto-push, auto-apply and the managed folder (admin). */
export function useUpdateSyncSettings(architectureId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SyncSettingsIn) =>
      unwrap(
        updateSyncSettingsV1ArchitecturesArchitectureGitRepositoryPatch({
          path: { architecture: architectureId },
          body,
          throwOnError: true,
        }),
      ),
    onSuccess: (repository) => {
      qc.setQueryData(keys.gitBinding(architectureId), repository)
      void qc.invalidateQueries({ queryKey: keys.gitState(architectureId) })
    },
  })
}

/** "Push now": render the head version into the managed folder and open/update the sync PR. */
export function usePushNow(architectureId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        pushNowV1ArchitecturesArchitectureGitExportsPost({
          path: { architecture: architectureId },
          throwOnError: true,
        }),
      ),
    onSuccess: () => {
      // The export runs in the background; its event refreshes the state. Refresh once soon too.
      setTimeout(() => void qc.invalidateQueries({ queryKey: keys.gitState(architectureId) }), 4000)
    },
  })
}

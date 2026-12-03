import { useMutation, useQueryClient } from '@tanstack/react-query'

import { newIntentKey } from '@/shared/api/idempotency'
import { keys } from '@/shared/api/keys'
import {
  createWorkspaceV1ProjectsProjectWorkspacesPost,
  deleteWorkspaceV1WorkspacesWorkspaceDelete,
  startWorkspaceV1WorkspacesWorkspaceStartPost,
  stopWorkspaceV1WorkspacesWorkspaceStopPost,
  unwrap,
  writeWorkspaceFilesV1WorkspacesWorkspaceFilesPost,
  type WorkspaceOut,
} from '@/shared/api/sdk'

/** Open a workbench sandbox for this architecture (60 min; the backend caps it). */
export function useStartSandbox(arcId: string, projectId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        createWorkspaceV1ProjectsProjectWorkspacesPost({
          path: { project: projectId ?? '' },
          body: { image: 'workbench', architecture: arcId, ttlMinutes: 60 },
          headers: { 'Idempotency-Key': newIntentKey() },
          throwOnError: true,
        }),
      ),
    onSuccess: (workspace) => qc.setQueryData<WorkspaceOut | null>(keys.sandbox(arcId), workspace),
  })
}

export type SandboxAction = 'stop' | 'start' | 'delete'

export function useSandboxAction(arcId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ workspaceId, action }: { workspaceId: string; action: SandboxAction }) => {
      const options = { path: { workspace: workspaceId }, throwOnError: true as const }
      if (action === 'stop') return unwrap(stopWorkspaceV1WorkspacesWorkspaceStopPost(options))
      if (action === 'start') return unwrap(startWorkspaceV1WorkspacesWorkspaceStartPost(options))
      return unwrap(deleteWorkspaceV1WorkspacesWorkspaceDelete(options))
    },
    // The answer is the state before the workflow acts; refetch (it polls while changing).
    onSettled: () => qc.invalidateQueries({ queryKey: keys.sandbox(arcId) }),
  })
}

export interface LoadSource {
  version?: string
  proposal?: string
}

/** Load Terraform: render the head, a version or a proposal into /workspace/<name>/. */
export function useLoadTerraform(arcId: string) {
  return useMutation({
    mutationFn: ({ workspaceId, source }: { workspaceId: string; source: LoadSource }) =>
      unwrap(
        writeWorkspaceFilesV1WorkspacesWorkspaceFilesPost({
          path: { workspace: workspaceId },
          body: { architecture: arcId, ...source },
          throwOnError: true,
        }),
      ),
  })
}

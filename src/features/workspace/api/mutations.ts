import { useMutation, useQueryClient } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  createArchitectureV1ProjectsProjectArchitecturesPost,
  createOrgV1OrgsPost,
  createProjectV1OrgsOrgProjectsPost,
  unwrap,
  updateArchitectureV1ArchitecturesArchitecturePatch,
  updateProjectV1ProjectsProjectPatch,
} from '@/shared/api/sdk'
import type {
  CreateArchitectureIn,
  UpdateArchitectureIn,
  CreateOrgIn,
  CreateProjectIn,
  UpdateProjectIn,
} from '@/shared/api/sdk'

export function useCreateOrg() {
  return useMutation({
    mutationFn: (body: CreateOrgIn) => unwrap(createOrgV1OrgsPost({ body, throwOnError: true })),
  })
}

export function useCreateProject(org: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateProjectIn) =>
      unwrap(createProjectV1OrgsOrgProjectsPost({ path: { org }, body, throwOnError: true })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.projects(org) }),
  })
}

export function useUpdateProject(org: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ projectId, body }: { projectId: string; body: UpdateProjectIn }) =>
      unwrap(
        updateProjectV1ProjectsProjectPatch({
          path: { project: projectId },
          body,
          throwOnError: true,
        }),
      ),
    onSuccess: (project) => {
      qc.setQueryData(keys.project(project.id), project)
      return qc.invalidateQueries({ queryKey: keys.projects(org) })
    },
  })
}

export function useCreateArchitecture(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateArchitectureIn) =>
      unwrap(
        createArchitectureV1ProjectsProjectArchitecturesPost({
          path: { project: projectId },
          body,
          throwOnError: true,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.architectures(projectId) }),
  })
}

export function useUpdateArchitecture(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      architectureId,
      body,
    }: {
      architectureId: string
      body: UpdateArchitectureIn
    }) =>
      unwrap(
        updateArchitectureV1ArchitecturesArchitecturePatch({
          path: { architecture: architectureId },
          body,
          throwOnError: true,
        }),
      ),
    onSuccess: (arc) => {
      qc.setQueryData(keys.architecture(arc.id), arc)
      return qc.invalidateQueries({ queryKey: keys.architectures(projectId) })
    },
  })
}

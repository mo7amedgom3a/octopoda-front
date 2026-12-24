import { useMutation, useQueryClient } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  proposeTemplateV1ArchitecturesArchitectureTemplateProposalsPost,
  unwrap,
} from '@/shared/api/sdk'

/** Open a proposal that adds the template's components to an architecture (never applies it). */
export function useProposeTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ architectureId, template }: { architectureId: string; template: string }) =>
      unwrap(
        proposeTemplateV1ArchitecturesArchitectureTemplateProposalsPost({
          path: { architecture: architectureId },
          body: { template },
          throwOnError: true,
        }),
      ),
    onSuccess: (_, { architectureId }) =>
      qc.invalidateQueries({ queryKey: keys.proposals(architectureId).slice(0, 2) }),
  })
}

import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { keys } from '@/shared/api/keys'
import {
  liveTerraformV1ArchitecturesArchitectureTerraformGet,
  previewTerraformV1ArchitecturesArchitectureVersionsVersionTerraformGet,
  unwrap,
} from '@/shared/api/sdk'

/** Render the deterministic Terraform module for one version, for the read-only editor preview. */
export function terraformModuleQuery(architectureId: string, versionId: string) {
  return queryOptions({
    queryKey: ['terraform-module', architectureId, versionId],
    queryFn: () =>
      unwrap(
        previewTerraformV1ArchitecturesArchitectureVersionsVersionTerraformGet({
          path: { architecture: architectureId, version: versionId },
          throwOnError: true,
        }),
      ),
    staleTime: 60_000,
  })
}

/**
 * The live head's module (or the one a proposal would produce). `graph.patched` invalidates it, so
 * the editor follows every change; the previous tree stays on screen while the new one renders.
 */
export function liveTerraformQuery(architectureId: string, proposalId?: string) {
  return queryOptions({
    queryKey: keys.terraform(architectureId, proposalId),
    queryFn: () =>
      unwrap(
        liveTerraformV1ArchitecturesArchitectureTerraformGet({
          path: { architecture: architectureId },
          query: proposalId ? { proposal: proposalId } : {},
          throwOnError: true,
        }),
      ),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })
}

/** Where a module comes from: the live head, a frozen version, or an open proposal. */
export type TerraformSource =
  | { kind: 'live' }
  | { kind: 'version'; versionId: string }
  | { kind: 'proposal'; proposalId: string }

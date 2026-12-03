import { queryOptions } from '@tanstack/react-query'

import {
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

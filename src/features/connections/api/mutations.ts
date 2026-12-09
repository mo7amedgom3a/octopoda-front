import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { errorMessage } from '@/components/feedback'
import { keys } from '@/shared/api/keys'
import {
  createTokenV1OrgsOrgTokensPost,
  type CreateTokenIn,
  revokeTokenV1OrgsOrgTokensTokenIdDelete,
  unwrap,
} from '@/shared/api/sdk'

/** Mint an MCP token. The secret is in the response exactly once; the dialog shows it. */
export function useCreateMcpToken(org: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateTokenIn) =>
      unwrap(createTokenV1OrgsOrgTokensPost({ path: { org }, body, throwOnError: true })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.orgTokens(org) }),
    onError: (error) => toast.error(errorMessage(error)),
  })
}

/** Revoke a token: agents using it stop on their next call (401). */
export function useRevokeMcpToken(org: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (tokenId: string) =>
      revokeTokenV1OrgsOrgTokensTokenIdDelete({
        path: { org, token_id: tokenId },
        throwOnError: true,
      }),
    onSuccess: () => {
      toast.success('Token revoked')
      void qc.invalidateQueries({ queryKey: keys.orgTokens(org) })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

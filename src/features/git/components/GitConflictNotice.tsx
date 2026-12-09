import { useQuery } from '@tanstack/react-query'
import { GitMerge } from 'lucide-react'

import { syncStateQuery } from '../api/queries'
import { autoApplyView, isGitConflict } from '../lib/sync'

/**
 * On a proposal a git merge produced but could not apply: it touches what the platform changed
 * since the last push. Accepting it here resolves the conflict (the result is pushed back).
 */
export function GitConflictNotice({
  architectureId,
  proposalId,
}: {
  architectureId: string
  proposalId: string
}) {
  const { data: state } = useQuery(syncStateQuery(architectureId))
  if (!isGitConflict(state, proposalId)) return null
  const view = autoApplyView(state?.autoApply)
  return (
    <div
      role="alert"
      data-testid="git-conflict-notice"
      className="border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs"
    >
      <GitMerge className="mt-px size-3.5 shrink-0" aria-hidden />
      <div>
        <p>
          Conflict with git: this merge changes things the platform also changed since the last
          push. Accept it to take the repository’s version (it is pushed back), or reject it and fix
          it in git.
        </p>
        {view && view.paths.length > 0 && (
          <p className="mt-1 font-mono">{view.paths.slice(0, 6).join(', ')}</p>
        )}
      </div>
    </div>
  )
}

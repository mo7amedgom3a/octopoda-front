import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'

import { Page } from '@/components/layout/Page'

/**
 * The GitHub App's Setup URL sends the browser here after an install or an update:
 * `/git/setup?installation=git_…&architecture=arc_…` (the API appends both).
 *
 * We send the person straight to the Git page of the architecture they started from, carrying the
 * installation id so the repository picker opens on it. No state is read here: the API already
 * recorded the installation in the signed, single-use callback.
 */
function GitSetupLanding() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { installation?: string; architecture?: string }

  useEffect(() => {
    const architecture = search.architecture
    if (!architecture) {
      void navigate({ to: '/', replace: true })
      return
    }
    void navigate({
      to: '/architectures/$architectureId/git',
      params: { architectureId: architecture },
      search: search.installation ? { installation: search.installation } : {},
      replace: true,
    })
  }, [navigate, search.architecture, search.installation])

  return (
    <Page title="GitHub connected">
      <p className="text-ink-3 flex items-center gap-2">
        <Loader2 className="size-4 animate-spin" /> Taking you to the repository picker…
      </p>
    </Page>
  )
}

export const Route = createFileRoute('/git/setup')({
  validateSearch: (search: Record<string, unknown>): { installation?: string; architecture?: string } => {
    const next: { installation?: string; architecture?: string } = {}
    if (typeof search.installation === 'string' && search.installation) {
      next.installation = search.installation
    }
    if (typeof search.architecture === 'string' && search.architecture) {
      next.architecture = search.architecture
    }
    return next
  },
  component: GitSetupLanding,
})

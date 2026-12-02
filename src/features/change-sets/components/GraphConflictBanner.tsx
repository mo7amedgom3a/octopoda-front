import { useState } from 'react'

import { ConflictBanner } from '@/components/feedback'
import { resolveConflict } from '@/services/changeset.service'
import { useGraphStore } from '@/stores/graph'

/** The graph store's open conflict, as a banner with Keep mine / Take theirs (W12). */
export function GraphConflictBanner() {
  const conflict = useGraphStore((s) => s.conflict)
  const [busy, setBusy] = useState(false)
  if (!conflict) return null
  const run = (resolution: 'mine' | 'theirs') => {
    setBusy(true)
    void resolveConflict(resolution).finally(() => setBusy(false))
  }
  return (
    <ConflictBanner
      message={conflict.message}
      paths={conflict.paths}
      busy={busy}
      onKeepMine={() => run('mine')}
      onTakeTheirs={() => run('theirs')}
    />
  )
}

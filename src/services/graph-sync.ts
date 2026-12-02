import { useEffect } from 'react'

import type { PublicOp } from '@/stores/graph'
import { useGraphStore } from '@/stores/graph'

import { reloadGraph } from './changeset.service'
import { onRealtime, onResync, useArchitectureChannel } from './realtime.service'

/**
 * Keep the graph store in step with one architecture (FE-02): load it, open the realtime channel,
 * apply `graph.patched` in revision order, and refetch on a gap or after a reconnect.
 * Mount once per studio.
 */
export function useGraphSync(arcId: string) {
  const status = useArchitectureChannel(arcId)

  useEffect(() => {
    useGraphStore.getState().open(arcId)
    void reloadGraph()

    const offPatch = onRealtime('graph.patched', (event) => {
      if (event.architectureId !== arcId) return
      const revision = event.revision ?? (event.payload.revision as number | undefined)
      if (revision == null) return
      const result = useGraphStore
        .getState()
        .applyPatch(revision, (event.payload.ops as PublicOp[]) ?? [])
      if (result === 'gap') void reloadGraph()
    })
    const offResync = onResync((id) => {
      if (id === arcId) void reloadGraph()
    })
    return () => {
      offPatch()
      offResync()
    }
  }, [arcId])

  return status
}

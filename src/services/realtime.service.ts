/**
 * Realtime events → query cache and stores (backlog §5). One socket per open architecture, mounted
 * by the studio layout via `useArchitectureChannel`. Feature stores subscribe with `onRealtime`.
 */
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { create } from 'zustand'
import { toast } from 'sonner'

import { keys } from '@/shared/api/keys'
import { ArchitectureSocket, type RealtimeEvent, type SocketStatus } from '@/shared/api/ws-client'

import { isOwnChangeSet } from './own-changes'

type Handler = (event: RealtimeEvent) => void
const handlers = new Map<string, Set<Handler>>()

/** Subscribe to one event type, a family (`agent.*`) or everything (`*`). Returns an unsubscribe. */
export function onRealtime(type: string, handler: Handler): () => void {
  let set = handlers.get(type)
  if (!set) handlers.set(type, (set = new Set()))
  set.add(handler)
  return () => set.delete(handler)
}

function emit(event: RealtimeEvent) {
  const family = `${event.type.split('.')[0]}.*`
  for (const key of [event.type, family, '*']) handlers.get(key)?.forEach((h) => h(event))
}

const resyncHandlers = new Set<(arcId: string) => void>()
/** Called after a reconnect so stores can refetch what they may have missed. */
export function onResync(handler: (arcId: string) => void) {
  resyncHandlers.add(handler)
  return () => resyncHandlers.delete(handler)
}

/** Cache updates per event type. Store-level handling (graph ops, agent stream) lives in features. */
export function routeEvent(qc: QueryClient, arcId: string, event: RealtimeEvent) {
  const inv = (queryKey: readonly unknown[]) => void qc.invalidateQueries({ queryKey })
  const p = event.payload
  switch (event.type) {
    case 'graph.patched':
      // The graph store applies ops itself; derived reads refetch.
      inv(keys.view(arcId))
      inv(keys.dsl(arcId))
      inv(keys.componentUi(arcId))
      if (typeof p.versionId === 'string') {
        inv(keys.versions(arcId))
        // Our own edits are already on screen; announce only changes made elsewhere. The echo can
        // beat our own HTTP response, so decide a moment later.
        setTimeout(() => {
          if (isOwnChangeSet(p.changeSetId)) return
          const label = typeof p.versionLabel === 'string' ? p.versionLabel : null
          toast(label ? `Version ${label} created` : 'The architecture was updated', {
            description: 'A change was made elsewhere.',
          })
        }, 1000)
      }
      break
    case 'layout.changed':
      inv(keys.layout(arcId))
      inv(keys.view(arcId))
      break
    case 'proposal.created':
    case 'proposal.updated':
    case 'proposal.accepted':
    case 'proposal.rejected':
      inv(['proposals', arcId])
      if (typeof p.proposalId === 'string') inv(keys.proposal(p.proposalId))
      break
    case 'run.finished':
    case 'evidence.attached':
      inv(['findings', arcId])
      inv(keys.estimate(arcId))
      inv(keys.view(arcId))
      if (typeof p.runId === 'string') inv(keys.run(p.runId))
      break
    case 'job.progress':
      if (typeof p.runId === 'string') inv(keys.run(p.runId))
      if (typeof p.jobId === 'string') inv(keys.importJob(p.jobId)) // import jobs (imp_…)
      break
    case 'import.completed':
    case 'import.failed':
      if (typeof p.jobId === 'string') inv(keys.importJob(p.jobId))
      inv(['proposals', arcId])
      break
    case 'sync.status':
      inv(['sync-health'])
      inv(['sync-attempts'])
      break
    case 'git.sync.completed':
    case 'git.sync.failed':
      inv(keys.gitSyncs(arcId))
      break
  }
  emit(event)
}

interface ChannelState {
  status: Record<string, SocketStatus>
  setStatus: (arcId: string, s: SocketStatus) => void
}
export const useRealtimeStatus = create<ChannelState>((set) => ({
  status: {},
  setStatus: (arcId, s) => set((st) => ({ status: { ...st.status, [arcId]: s } })),
}))

/** Open the realtime channel for an architecture while the component is mounted. */
export function useArchitectureChannel(arcId: string | undefined) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!arcId) return
    const socket = new ArchitectureSocket(arcId, {
      onEvent: (event) => routeEvent(qc, arcId, event),
      onResync: () => {
        // Anything for this architecture may be stale after a gap.
        void qc.invalidateQueries({ predicate: (q) => q.queryKey[1] === arcId })
        resyncHandlers.forEach((h) => h(arcId))
      },
      onStatus: (s) => useRealtimeStatus.getState().setStatus(arcId, s),
    })
    socket.start()
    return () => socket.stop()
  }, [arcId, qc])
  return useRealtimeStatus((s) => (arcId ? s.status[arcId] : undefined))
}

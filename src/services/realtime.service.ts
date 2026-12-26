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
      // The graph store applies ops itself; derived reads refetch. Every view derived from the graph
      // follows: the Terraform tree, the live cost, the quick security checks and the dashboards.
      inv(keys.view(arcId))
      inv(keys.dsl(arcId))
      inv(keys.componentUi(arcId))
      inv(['terraform', arcId])
      inv(keys.liveCost(arcId))
      inv(['cost-scenario', arcId])
      inv(['checks', arcId])
      inv(['insights'])
      useLiveChanges.getState().patched(arcId, typeof p.revision === 'number' ? p.revision : null)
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
    case 'pages.changed':
      inv(keys.pages(arcId))
      inv(keys.view(arcId))
      break
    case 'proposal.created':
    case 'proposal.updated':
    case 'proposal.accepted':
    case 'proposal.rejected':
      inv(['proposals', arcId])
      // `proposal.updated` with `sync` = the head moved and the warehouse rebased the proposal (or
      // found it stale): its change set's base revision and its diff changed with it.
      if (typeof p.changeSetId === 'string') inv(keys.changeSet(p.changeSetId))
      if (typeof p.proposalId === 'string') {
        inv(keys.proposal(p.proposalId))
        inv(keys.terraform(arcId, p.proposalId))
        inv(keys.quickChecks(arcId, p.proposalId))
      }
      break
    case 'run.finished':
    case 'evidence.attached':
      inv(['findings', arcId])
      inv(keys.estimate(arcId))
      inv(keys.view(arcId))
      inv(['insights'])
      useLiveChanges.getState().scanned(arcId)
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
    case 'git.sync.applied':
    case 'git.sync.held':
    case 'git.sync.conflict':
      inv(keys.gitSyncs(arcId))
      inv(keys.gitState(arcId))
      if (event.type === 'git.sync.applied') inv(keys.versions(arcId))
      if (event.type !== 'git.sync.completed' && event.type !== 'git.sync.failed')
        inv(['proposals', arcId])
      if (typeof p.syncId === 'string') {
        inv(keys.gitSync(p.syncId))
        inv(keys.gitComment(p.syncId))
      }
      // A finished sync can open or update its fix PR.
      inv(['git-pull-requests'])
      break
    case 'git.export.completed':
    case 'git.export.failed':
      // Platform → git: the sync branch moved (or the push failed); the rolling PR may be new.
      inv(keys.gitState(arcId))
      inv(keys.versions(arcId))
      inv(['git-pull-requests'])
      break
    case 'git.onboarding.updated':
      inv(keys.gitOnboarding(arcId))
      if (p.status === 'succeeded') inv(['proposals', arcId])
      break
  }
  emit(event)
}

interface LiveChangesState {
  /** When the graph last changed (ms) and to which revision, per architecture. */
  lastPatch: Record<string, { at: number; revision: number | null }>
  /** When a scan last finished per architecture (a pending auto-scan clears then). */
  lastScan: Record<string, number>
  patched: (arcId: string, revision: number | null) => void
  scanned: (arcId: string) => void
}
/** What changed lately, for "full scan in ~60 s" and "updated just now" hints. */
export const useLiveChanges = create<LiveChangesState>((set) => ({
  lastPatch: {},
  lastScan: {},
  patched: (arcId, revision) =>
    set((st) => ({ lastPatch: { ...st.lastPatch, [arcId]: { at: Date.now(), revision } } })),
  scanned: (arcId) => set((st) => ({ lastScan: { ...st.lastScan, [arcId]: Date.now() } })),
}))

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

/**
 * Graph writes (FE-02). Every canvas / inspector edit goes through `submitUiActions`:
 *
 *   draw the predicted result → POST ui/actions (Idempotency-Key) →
 *     200      keep drawing until the committed graph reaches the new revision (graph.patched,
 *              or a refetch if the event is late), then the overlay is replaced by the real thing
 *     400      roll back; return the issues (intent choices, allowed targets…) to the caller
 *     409 stale  refetch the graph and re-apply once on the new head
 *     409 conflict  roll back and open the conflict banner (Keep mine / Take theirs)
 *
 * Undo submits the inverse actions as a new change set; there is no local-only undo.
 */
import { toast } from 'sonner'

import { errorMessage } from '@/components/feedback'
import { type ApiError, isApiError } from '@/shared/api/errors'
import { IDEMPOTENCY_HEADER, newIntentKey } from '@/shared/api/idempotency'
import {
  type ActionsOut,
  dispatchActionsV1ArchitecturesArchitectureUiActionsPost,
  getChangeSetV1ChangeSetsChangeSetGet,
  getGraphV1ArchitecturesArchitectureGraphGet,
  type Resolution,
  resolveConflictV1ChangeSetsChangeSetResolvePost,
  unwrap,
} from '@/shared/api/sdk'
import {
  type GraphData,
  inverseActions,
  overlappingPaths,
  predictOps,
  selectDisplayGraph,
  type UiAction,
  useGraphStore,
} from '@/stores/graph'

import { rememberOwnChangeSet } from './own-changes'
import { confirmOwnCode, editedByActions } from './own-code'

export const STALE = 'OCTO_WH_409_STALE_REVISION'
export const CONFLICT = 'OCTO_WH_409_CONFLICT'
/** How long to wait for `graph.patched` before refetching the graph ourselves. */
const PATCH_GRACE_MS = 1500

export interface ActionIssue {
  code: string
  message: string
  actionIndex?: number
  fix?: { choices?: string[]; targets?: string[]; [key: string]: unknown }
  [key: string]: unknown
}

export type SubmitResult =
  | { ok: true; out: ActionsOut }
  | { ok: false; reason: 'invalid'; issues: ActionIssue[]; message: string; out?: ActionsOut }
  | { ok: false; reason: 'conflict'; changeSetId: string | null; message: string }
  | { ok: false; reason: 'cancelled'; message: string }
  | { ok: false; reason: 'error'; error: unknown; message: string }

interface SubmitOptions {
  /** Validate only; nothing is written or drawn. */
  dryRun?: boolean
  /** Shown in the undo toast / history. */
  label?: string
  /** Record an inverse for undo (default true). */
  undoable?: boolean
  /** This is an undone edit being done again: what else was undone can still be redone. */
  redone?: boolean
  /** Don't toast failures; the caller shows them (e.g. the intent picker). */
  quiet?: boolean
  /** Re-apply on a stale revision even if someone changed the same fields ("Keep mine"). */
  force?: boolean
  /** The canvas page whose layout the positions belong to (default: the main diagram). */
  viewId?: string
  /** Skip the question about components defined in the person's own Terraform (undo). */
  confirmed?: boolean
}

// --- graph loading -------------------------------------------------------------------------

let inflight: Promise<void> | null = null

/** (Re)load the committed graph. Concurrent calls share one request. */
export function reloadGraph(): Promise<void> {
  const arcId = useGraphStore.getState().arcId
  if (!arcId) return Promise.resolve()
  if (inflight) return inflight
  useGraphStore.getState().startLoading()
  inflight = unwrap(
    getGraphV1ArchitecturesArchitectureGraphGet({
      path: { architecture: arcId },
      throwOnError: true,
    }),
  )
    .then((graph) => useGraphStore.getState().setLoaded(graph))
    .catch((error: unknown) => useGraphStore.getState().setLoadError(error))
    .finally(() => {
      inflight = null
    })
  return inflight
}

// --- submit --------------------------------------------------------------------------------

function issuesOf(out: ActionsOut | undefined): ActionIssue[] {
  return (out?.issues ?? []) as ActionIssue[]
}

async function dispatch(
  arcId: string,
  baseRevision: number,
  actions: UiAction[],
  dryRun: boolean,
  viewId?: string,
  key?: string,
) {
  return unwrap(
    dispatchActionsV1ArchitecturesArchitectureUiActionsPost({
      path: { architecture: arcId },
      body: { baseRevision, actions, dryRun, viewId },
      headers: key ? { [IDEMPOTENCY_HEADER]: key } : undefined,
      throwOnError: true,
    }),
  )
}

/** Validate a batch without writing (drop previews, connection hints). Never throws. */
export async function dryRunUiActions(actions: UiAction[], viewId?: string): Promise<SubmitResult> {
  return submitUiActions(actions, { dryRun: true, quiet: true, viewId })
}

export async function submitUiActions(
  actions: UiAction[],
  opts: SubmitOptions = {},
): Promise<SubmitResult> {
  if (!opts.dryRun && !opts.confirmed && !(await confirmOwnCode(editedByActions(actions)))) {
    return { ok: false, reason: 'cancelled', message: 'Nothing was changed.' }
  }
  // Read after the question: the graph may have moved while it was open.
  const store = useGraphStore.getState()
  const { arcId, committed } = store
  if (!arcId || !committed) {
    return { ok: false, reason: 'error', error: null, message: 'The graph is still loading.' }
  }

  if (opts.dryRun) {
    try {
      const out = await dispatch(arcId, committed.revision, actions, true, opts.viewId)
      return { ok: true, out }
    } catch (error) {
      return failure(error)
    }
  }

  const before: GraphData = selectDisplayGraph(store) ?? committed
  const entryId = crypto.randomUUID()
  const touchesGraph = actions.some((a) => a.type !== 'position')
  if (touchesGraph) {
    store.addPending({
      id: entryId,
      actions,
      predicted: predictOps(actions, before),
      awaitRevision: null,
      idMap: {},
    })
  }

  let base = committed.revision
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = await dispatch(arcId, base, actions, false, opts.viewId, newIntentKey())
      onApplied(entryId, touchesGraph, out)
      if (opts.undoable !== false && touchesGraph && out.applied) {
        const inverse = inverseActions(actions, before, out.idMap as Record<string, string>)
        if (inverse && inverse.length > 0) {
          useGraphStore.getState().pushUndo(
            {
              label: opts.label ?? 'Edit',
              inverse,
              actions,
              idMap: out.idMap as Record<string, string>,
              viewId: opts.viewId,
            },
            opts.redone,
          )
        }
      }
      return { ok: true, out }
    } catch (error) {
      if (isApiError(error) && error.code === STALE && attempt === 0) {
        // Someone else committed first and nothing of ours was stored. Re-apply on the new head,
        // unless they changed a field this edit touches: then the person decides (W12).
        await reloadGraph()
        const head = useGraphStore.getState().committed
        const overlap = head && !opts.force ? overlappingPaths(actions, committed, head) : []
        if (overlap.length > 0) {
          useGraphStore.getState().dropPending(entryId)
          const message = 'Someone changed this while you were editing.'
          useGraphStore.getState().setConflict({
            kind: 'stale',
            actions,
            label: opts.label ?? 'Edit',
            viewId: opts.viewId,
            message,
            paths: overlap,
          })
          return { ok: false, reason: 'conflict', changeSetId: null, message }
        }
        base = head?.revision ?? base
        continue
      }
      useGraphStore.getState().dropPending(entryId)
      const result = failure(error)
      if (result.ok === false && result.reason === 'conflict' && result.changeSetId) {
        void openConflict(result.changeSetId, result.message)
      } else if (!opts.quiet && result.ok === false) {
        toast.error(result.message)
      }
      return result
    }
  }
  useGraphStore.getState().dropPending(entryId)
  return {
    ok: false,
    reason: 'error',
    error: null,
    message: 'The graph keeps changing. Try again.',
  }
}

function onApplied(entryId: string, touchesGraph: boolean, out: ActionsOut) {
  rememberOwnChangeSet(out.changeSetId)
  if (!touchesGraph) return
  const store = useGraphStore.getState()
  if (!out.applied || out.revision == null) {
    store.dropPending(entryId)
    return
  }
  store.confirmPending(entryId, out.revision, out.idMap as Record<string, string>)
  const target = out.revision
  setTimeout(() => {
    const now = useGraphStore.getState()
    if ((now.committed?.revision ?? 0) < target) void reloadGraph()
  }, PATCH_GRACE_MS)
}

function failure(error: unknown): Exclude<SubmitResult, { ok: true }> {
  if (!isApiError(error)) return { ok: false, reason: 'error', error, message: errorMessage(error) }
  const out = (error as ApiError).body<ActionsOut>()
  const issues = issuesOf(out)
  if (error.code === CONFLICT && out?.changeSetId) {
    return {
      ok: false,
      reason: 'conflict',
      changeSetId: out.changeSetId,
      message: out.message ?? 'Someone changed this while you were editing.',
    }
  }
  if (issues.length > 0) {
    // Warnings (`blocking: false`, e.g. "expects function_name") ride along with the real reason;
    // lead with the issue that actually blocked the batch.
    const reason = issues.find((i) => i.blocking !== false) ?? issues[0]!
    return {
      ok: false,
      reason: 'invalid',
      issues,
      out,
      message: reason.message || error.message,
    }
  }
  return { ok: false, reason: 'error', error, message: error.message }
}

// --- conflicts -----------------------------------------------------------------------------

async function openConflict(changeSetId: string, message: string) {
  const store = useGraphStore.getState()
  store.setConflict({ kind: 'server', changeSetId, message, paths: [] })
  try {
    const cs = await unwrap(
      getChangeSetV1ChangeSetsChangeSetGet({
        path: { change_set: changeSetId },
        throwOnError: true,
      }),
    )
    const open = useGraphStore.getState().conflict
    if (open?.kind === 'server' && open.changeSetId === changeSetId) {
      useGraphStore.getState().setConflict({ ...open, paths: cs.conflictPaths })
    }
  } catch {
    // The banner works without the paths.
  }
  void reloadGraph()
}

/** Keep mine (apply my change over theirs) or take theirs (drop mine). */
export async function resolveConflict(resolution: Extract<Resolution, 'mine' | 'theirs'>) {
  const conflict = useGraphStore.getState().conflict
  if (!conflict) return
  if (conflict.kind === 'stale') {
    useGraphStore.getState().setConflict(null)
    if (resolution === 'theirs') {
      toast.success('Took their change')
      return
    }
    const result = await submitUiActions(conflict.actions, {
      label: conflict.label,
      viewId: conflict.viewId,
      force: true,
    })
    if (result.ok) toast.success('Kept your change')
    return
  }
  try {
    await unwrap(
      resolveConflictV1ChangeSetsChangeSetResolvePost({
        path: { change_set: conflict.changeSetId },
        body: { resolution },
        throwOnError: true,
      }),
    )
    useGraphStore.getState().setConflict(null)
    toast.success(resolution === 'mine' ? 'Kept your change' : 'Took their change')
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    await reloadGraph()
  }
}

export function dismissConflict() {
  useGraphStore.getState().setConflict(null)
}

// --- undo ----------------------------------------------------------------------------------

/** Undo the last edit by submitting its inverse as a new change set. */
export async function undo(): Promise<boolean> {
  const entry = useGraphStore.getState().popUndo()
  if (!entry) return false
  const result = await submitUiActions(entry.inverse, {
    undoable: false,
    confirmed: true,
    label: `Undo ${entry.label}`,
  })
  if (!result.ok) toast.error(`Couldn't undo: ${result.message}`)
  else if (entry.actions) useGraphStore.getState().pushRedo(entry)
  return result.ok
}

/** Do the last undone edit again. */
export async function redo(): Promise<boolean> {
  const entry = useGraphStore.getState().popRedo()
  if (!entry?.actions) return false
  const result = await submitUiActions(entry.actions, {
    label: entry.label,
    viewId: entry.viewId,
    confirmed: true,
    redone: true,
  })
  if (!result.ok) {
    toast.error(`Couldn't redo: ${result.message}`)
    return false
  }
  for (const [ref, id] of Object.entries(entry.idMap ?? {})) {
    const again = (result.out.idMap as Record<string, string>)[ref]
    if (again && again !== id) useGraphStore.getState().renameInRedo(id, again)
  }
  return true
}

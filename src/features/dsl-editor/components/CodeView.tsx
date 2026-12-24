import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlignLeft, CircleAlert, Eye, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ConflictBanner, ErrorState, errorMessage } from '@/components/feedback'
import { DiffChip } from '@/components/status'
import { architectureQuery } from '@/features/architecture-canvas'
import { reloadGraph } from '@/services/changeset.service'
import { isApiError } from '@/shared/api/errors'
import type { CompileOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'
import { confirmOwnCode, editedByOps } from '@/services/own-code'
import { type PublicOp, useGraphStore } from '@/stores/graph'

import {
  compileOcto,
  dslQuery,
  formatOcto,
  languageQuery,
  submitOcto,
  versionDslQuery,
  versionsQuery,
} from '../api/queries'
import { firstChangedLine } from '../lib/context'
import { merge3, type MergeResult } from '../lib/merge'
import { OctoEditor } from './OctoEditor'

const COMPILE_DELAY_MS = 400
const HEAD = '__head__'

interface Base {
  revision: number
  text: string
}

/**
 * The `.octo` editor (FE-04). Text in, change set out:
 * - compiles as you type (diagnostics + a "will change" preview), against the head revision
 * - Save submits the compiled ops at that revision (one change set, source `dsl`)
 * - if the head moves under you, your edits are merged onto it line by line (three-way, with the
 *   text you started from as the base); overlapping edits ask Keep mine / Take theirs
 */
export function CodeView({ arcId }: { arcId: string }) {
  const qc = useQueryClient()
  const head = useQuery(dslQuery(arcId))
  const language = useQuery(languageQuery())
  const arc = useQuery(architectureQuery(arcId))
  const versions = useQuery(versionsQuery(arcId))
  const canEdit = usePermission('edit')
  const [version, setVersion] = useState(HEAD)
  const versionText = useQuery({ ...versionDslQuery(arcId, version), enabled: version !== HEAD })
  const readOnly = !canEdit || Boolean(arc.data?.archivedAt) || version !== HEAD

  const [base, setBase] = useState<Base | null>(null)
  const [text, setText] = useState('')
  const [compiled, setCompiled] = useState<{ text: string; result: CompileOut } | null>(null)
  const [compileError, setCompileError] = useState<unknown>(null)
  const [conflict, setConflict] = useState<{ merge: MergeResult; theirs: Base } | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const dirty = base !== null && text !== base.text

  // --- following the head ---------------------------------------------------------------------
  // React's "adjust state while rendering" pattern: react to a new head revision exactly once.
  // While our own save is landing, leave new heads unseen: the save adopts the head it fetches,
  // and anything newer (a teammate committing meanwhile) is merged once the save is done.
  // Marking it seen here would lose their change from the editor, and the next save would undo it.
  const [seenHead, setSeenHead] = useState<number | null>(null)
  if (head.data && head.data.revision !== seenHead && !saving) {
    setSeenHead(head.data.revision)
    const next = { revision: head.data.revision, text: head.data.text }
    const known =
      base !== null &&
      (next.revision < base.revision ||
        (next.revision === base.revision && next.text === base.text))
    if (known) {
      // Already have it (the save path adopted this head, or a newer one).
    } else if (!base || (!dirty && !conflict)) {
      setBase(next)
      setText(next.text)
      setConflict(null)
    } else if (!conflict) {
      // Someone committed while you were editing: put your edits on top of theirs.
      const merge = merge3(base.text, text, next.text)
      if (merge.conflicts.length === 0) {
        setBase(next)
        setText(merge.mine)
        setNotice(
          'The architecture changed while you were editing. Your edits were merged onto it. Review and save.',
        )
      } else {
        setConflict({ merge, theirs: next })
      }
    }
  }

  const resolve = (choice: 'mine' | 'theirs') => {
    if (!conflict) return
    setBase(conflict.theirs)
    setText(choice === 'mine' ? conflict.merge.mine : conflict.merge.theirs)
    setConflict(null)
    setNotice(choice === 'mine' ? 'Kept your lines. Review the result and save.' : null)
  }

  // --- compile as you type ----------------------------------------------------------------------

  const aborter = useRef<AbortController | null>(null)
  useEffect(() => {
    if (!base || readOnly || !dirty) return
    const timer = setTimeout(async () => {
      aborter.current?.abort()
      const controller = new AbortController()
      aborter.current = controller
      try {
        const result = await compileOcto(arcId, text, controller.signal)
        if (!controller.signal.aborted) {
          setCompiled({ text, result })
          setCompileError(null)
        }
      } catch (error) {
        if (!controller.signal.aborted) setCompileError(error)
      }
    }, COMPILE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [arcId, text, base, dirty, readOnly])

  const current = dirty && compiled && compiled.text === text ? compiled.result : null
  const diagnostics = current?.diagnostics ?? []
  const errors = diagnostics.filter((d) => d.severity === 'error').length
  const summary = current?.summary
  const changeCount = current ? current.ops.length : 0
  const canSave =
    !readOnly &&
    !saving &&
    !conflict &&
    dirty &&
    current !== null &&
    current.ok &&
    changeCount > 0 &&
    errors === 0

  // --- save ------------------------------------------------------------------------------------

  const save = async () => {
    if (!canSave || !current || !base) return
    if (!(await confirmOwnCode(editedByOps(current.ops as PublicOp[])))) return
    setSaving(true)
    setNotice(null)
    const savedText = text
    try {
      const ref = `${arc.data?.slug ?? 'architecture'}.octo:${firstChangedLine(base.text, savedText)}`
      const out = await submitOcto(arcId, {
        baseRevision: current.baseRevision,
        ops: current.ops as never,
        ref,
      })
      toast.success(changeCount === 1 ? 'Saved 1 change' : `Saved ${changeCount} changes`)
      void reloadGraph()
      // Take the canonical text back, keeping anything typed while saving.
      const fresh = await qc.fetchQuery({ ...dslQuery(arcId), staleTime: 0 })
      const next = { revision: Math.max(fresh.revision, out.revision ?? 0), text: fresh.text }
      setBase(next)
      setText((now) => (now === savedText ? fresh.text : merge3(savedText, now, fresh.text).mine))
      setCompiled(null)
      setConflict(null)
    } catch (error) {
      if (isApiError(error) && error.code === 'OCTO_WH_409_STALE_REVISION') {
        // Someone committed first: merge your edits onto the new head, then it recompiles and you
        // save again (nothing of theirs is undone).
        const fresh = await qc.fetchQuery({ ...dslQuery(arcId), staleTime: 0 })
        const next = { revision: fresh.revision, text: fresh.text }
        const merge = merge3(base.text, savedText, fresh.text)
        setSeenHead(fresh.revision)
        if (merge.conflicts.length === 0) {
          setBase(next)
          setText(merge.mine)
          setNotice(
            'Someone changed the architecture first. Your edits were merged onto the latest. Review and save again.',
          )
        } else {
          setConflict({ merge, theirs: next })
        }
      } else if (
        isApiError(error) &&
        error.isConflict &&
        typeof error.details.changeSetId === 'string'
      ) {
        const conflicts = (error.details.conflicts as { path?: string }[] | undefined) ?? []
        useGraphStore.getState().setConflict({
          kind: 'server',
          changeSetId: error.details.changeSetId,
          message: error.message,
          paths: conflicts.map((c) => c.path ?? '').filter(Boolean),
        })
      } else {
        const issues = isApiError(error)
          ? (error.details.issues as { message: string }[] | undefined)
          : undefined
        toast.error(issues?.[0]?.message ?? errorMessage(error))
      }
    } finally {
      setSaving(false)
    }
  }

  const format = async () => {
    try {
      const out = await formatOcto(text)
      if (out.ok) setText(out.text)
      else toast.error(out.diagnostics[0]?.message ?? 'Fix the errors first, then format.')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  // --- render ----------------------------------------------------------------------------------

  const shown = version === HEAD ? text : (versionText.data ?? '')
  const firstError = diagnostics.find((d) => d.severity === 'error')
  const [reveal, setReveal] = useState<number | null>(null)

  if (head.error) return <ErrorState error={head.error} onRetry={() => void head.refetch()} />
  if (!language.data || !base) {
    return <Skeleton className="m-4 h-[calc(100%-2rem)] rounded-lg" />
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="code-view">
      <div className="bg-surface flex h-10 shrink-0 items-center gap-2 border-b px-2">
        <Select value={version} onValueChange={setVersion}>
          <SelectTrigger size="sm" className="h-7 w-36 shrink-0 text-sm" aria-label="Version">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={HEAD}>Latest</SelectItem>
            {(versions.data ?? []).map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.label} <span className="text-ink-3">· rev {v.graphRevision}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {version === HEAD && dirty && errors === 0 && (
          <ChangePreview
            summary={summary}
            pending={!current && !compileError}
            count={changeCount}
          />
        )}
        {errors > 0 && (
          <button
            type="button"
            onClick={() => setReveal(firstError?.line ?? null)}
            className="bg-diff-removed-bg text-2xs text-diff-removed-fg inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 font-medium whitespace-nowrap"
          >
            <CircleAlert className="size-3" /> {errors} {errors === 1 ? 'problem' : 'problems'}
          </button>
        )}
        <div className="ml-auto flex items-center gap-1">
          {readOnly ? (
            <Badge variant="secondary">
              <Eye /> {version !== HEAD ? 'Past version · read only' : 'View only'}
            </Badge>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setText(base.text)}
                disabled={!dirty || saving}
              >
                <RotateCcw /> Revert
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void format()} disabled={saving}>
                <AlignLeft /> Format
              </Button>
              <Button
                size="sm"
                onClick={() => void save()}
                disabled={!canSave}
                aria-keyshortcuts="Meta+S"
              >
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </>
          )}
        </div>
      </div>
      {conflict && (
        <div className="border-b px-3 py-2">
          <ConflictBanner
            message="You and someone else changed the same lines."
            paths={conflict.merge.conflicts.map((c) => `line ${c.line}`)}
            onKeepMine={() => resolve('mine')}
            onTakeTheirs={() => resolve('theirs')}
          />
        </div>
      )}
      {notice && !conflict && (
        <div
          className="bg-highlight flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs"
          role="status"
        >
          {notice}
          <button
            type="button"
            className="text-ink-3 hover:text-ink"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      {compileError !== null && dirty && (
        <div className="border-b px-3 py-2">
          <ErrorState compact error={compileError} />
        </div>
      )}
      <div className="min-h-0 flex-1">
        <OctoEditor
          value={shown}
          onChange={(v) => version === HEAD && setText(v)}
          language={language.data}
          diagnostics={version === HEAD ? diagnostics : []}
          readOnly={readOnly}
          onSave={() => void save()}
          revealLine={reveal ?? conflict?.merge.conflicts[0]?.line ?? null}
        />
      </div>
    </div>
  )
}

/** "+1 ~2 −0" chip; the op list on demand (README §3: "3 changes" preview chip). */
function ChangePreview({
  summary,
  pending,
  count,
}: {
  summary: CompileOut['summary'] | undefined
  pending: boolean
  count: number
}) {
  if (pending || !summary)
    return <span className="text-2xs text-ink-4 shrink-0 whitespace-nowrap">Checking…</span>
  if (count === 0)
    return <span className="text-2xs text-ink-3 shrink-0 whitespace-nowrap">No changes</span>
  const changed =
    summary.updated.length + Object.keys(summary.renamed).length + summary.reparented.length
  const rows: [string, string[]][] = [
    ['Added', summary.added],
    ['Changed', summary.updated],
    ['Renamed', Object.entries(summary.renamed).map(([a, b]) => `${a} → ${b}`)],
    ['Moved', summary.reparented],
    ['Removed', summary.removed],
  ]
  const edges = summary.edgesAdded + summary.edgesUpdated + summary.edgesRemoved
  return (
    <Popover>
      <PopoverTrigger
        className="focus-visible:ring-ring/50 rounded-full focus-visible:ring-2 focus-visible:outline-none"
        aria-label="Changes to save"
      >
        <DiffChip
          added={summary.added.length + summary.edgesAdded}
          changed={changed + summary.edgesUpdated}
          removed={summary.removed.length + summary.edgesRemoved}
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-2 text-xs">
        {rows
          .filter(([, items]) => items.length > 0)
          .map(([label, items]) => (
            <div key={label}>
              <p className="text-2xs text-ink-3 font-medium tracking-[0.3px] uppercase">{label}</p>
              <p className="font-mono">{items.join(', ')}</p>
            </div>
          ))}
        {edges > 0 && (
          <p className="text-ink-3">
            Connections: +{summary.edgesAdded} ~{summary.edgesUpdated} −{summary.edgesRemoved}
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}

import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Check, GitPullRequest, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import { ErrorState, errorMessage, fixHint, ListSkeleton } from '@/components/feedback'
import { ProvenanceTag, StatusBadge } from '@/components/status'
import { catalogQuery } from '@/features/architecture-canvas'
import { GitConflictNotice } from '@/features/git'
import { STALE } from '@/services/changeset.service'
import { isApiError } from '@/shared/api/errors'
import type { ProposalOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Textarea } from '@/shared/ui/textarea'

import { useAcceptProposal, useOpenProposalPr, useRejectProposal } from '../api/mutations'
import { useProposalReview } from '../hooks/useProposalReview'
import type { ComponentChange, DiffKind, EdgeChange, FieldChange } from '../lib/ghost'
import { proposalSource, STATUS_LABEL } from '../lib/source'
import { ImpactLine } from './ImpactLine'

const GLYPH: Record<DiffKind, { g: string; cls: string; word: string }> = {
  added: { g: '+', cls: 'text-diff-added-fg', word: 'Added' },
  changed: { g: '~', cls: 'text-diff-changed-fg', word: 'Changed' },
  removed: { g: '−', cls: 'text-diff-removed-fg', word: 'Removed' },
}

/** Right panel: what a proposal does, its impact, and Accept / Reject (people, engineer+). */
export function ProposalDetail({
  proposalId,
  onBack,
  onClosed,
}: {
  proposalId: string
  onBack: () => void
  /** After a decision: leave review mode. */
  onClosed: () => void
}) {
  const review = useProposalReview(proposalId)
  const p = review.proposal.data
  if (review.isLoading)
    return (
      <div className="p-3">
        <ListSkeleton rows={4} />
      </div>
    )
  if (review.error || !p)
    return (
      <div className="p-3">
        <BackButton onBack={onBack} />
        <ErrorState error={review.error} onRetry={() => void review.proposal.refetch()} />
      </div>
    )
  return <Detail key={p.id} p={p} review={review} onBack={onBack} onClosed={onClosed} />
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <Button variant="ghost" size="xs" onClick={onBack} className="-ml-1.5">
      <ArrowLeft /> All proposals
    </Button>
  )
}

function Detail({
  p,
  review,
  onBack,
  onClosed,
}: {
  p: ProposalOut
  review: ReturnType<typeof useProposalReview>
  onBack: () => void
  onClosed: () => void
}) {
  const canDecide = usePermission('decide')
  const accept = useAcceptProposal(p)
  const [rejecting, setRejecting] = useState(false)
  const [refused, setRefused] = useState<{ current: number | null } | null>(null)
  const cs = review.changeSet.data
  const src = proposalSource(p, cs)
  const open = p.status === 'open'
  const stale = review.stale || refused !== null
  const warnings = cs?.validation?.issues ?? []

  const onAccept = () =>
    accept.mutate(undefined, {
      onSuccess: (out) => {
        toast.success(`Accepted “${p.title}”`, {
          description:
            out.revision != null
              ? `The architecture is now at revision ${out.revision}.`
              : 'The change is applied.',
        })
        onClosed()
      },
      onError: (e) => {
        if (isApiError(e) && e.code === STALE) {
          const current = e.details?.currentRevision
          setRefused({ current: typeof current === 'number' ? current : null })
          return
        }
        toast.error(errorMessage(e), { description: fixHint(e) })
      },
    })

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="proposal-detail">
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3">
        <BackButton onBack={onBack} />
        <header className="space-y-2">
          <div className="flex items-start gap-2">
            <h2 className="text-md min-w-0 flex-1 leading-snug font-semibold">{p.title}</h2>
            {!open && <Badge variant="secondary">{STATUS_LABEL[p.status]}</Badge>}
          </div>
          <p className="text-2xs text-ink-3 flex flex-wrap items-center gap-2">
            <ProvenanceTag source={src.source} detail={src.detail} />
            <span>
              {p.createdBy.name ?? p.createdBy.id} · <RelativeTime value={p.createdAt} />
            </span>
          </p>
          <ImpactLine proposal={p} />
        </header>

        {p.rationale && <p className="text-ink-2 text-sm whitespace-pre-line">{p.rationale}</p>}

        {open && stale && (
          <Notice tone="changed">
            The architecture changed since this was proposed
            {cs && ` (revision ${cs.baseRevision} → ${refused?.current ?? review.head ?? '?'})`}. It
            can’t be accepted as it is; ask for it to be proposed again, or reject it.
          </Notice>
        )}
        {open && <GitConflictNotice architectureId={p.architectureId} proposalId={p.id} />}
        {review.ghost && !review.ghost.ok && <Notice tone="removed">{review.ghost.reason}</Notice>}

        {review.ghost?.ok ? (
          <Changes
            components={review.ghost.diff.componentChanges}
            edges={review.ghost.diff.edgeChanges}
          />
        ) : (
          <HandleChanges p={p} />
        )}

        {warnings.length > 0 && (
          <details className="text-sm">
            <summary className="text-ink-2 cursor-pointer select-none">
              {warnings.length} {warnings.length === 1 ? 'note' : 'notes'} from validation
            </summary>
            <ul className="mt-2 space-y-1.5">
              {warnings.map((w, i) => (
                <li key={i} className="flex items-start gap-2">
                  <StatusBadge kind="severity" value={w.severity} className="shrink-0" />
                  <span className="text-ink-2 text-xs">{w.message}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {!open && (
          <>
            <Decision p={p} />
            <OpenPrButton p={p} />
          </>
        )}
      </div>

      {open &&
        (canDecide ? (
          <div className="flex items-center justify-end gap-2 border-t p-3">
            <Button variant="outline" size="sm" onClick={() => setRejecting(true)}>
              <X /> Reject
            </Button>
            <OpenPrButton p={p} />
            <Button size="sm" onClick={onAccept} disabled={stale || accept.isPending}>
              <Check /> {accept.isPending ? 'Accepting…' : 'Accept proposal'}
            </Button>
          </div>
        ) : (
          <p className="text-2xs text-ink-3 border-t p-3">
            You can review this proposal. Accepting or rejecting it needs the engineer role.
          </p>
        ))}
      <RejectDialog p={p} open={rejecting} onOpenChange={setRejecting} onDone={onClosed} />
    </div>
  )
}

function Notice({ tone, children }: { tone: 'changed' | 'removed'; children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs',
        tone === 'changed'
          ? 'border-diff-changed/40 bg-diff-changed-bg text-diff-changed-fg'
          : 'border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg',
      )}
    >
      <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
      <p>{children}</p>
    </div>
  )
}

function Changes({ components, edges }: { components: ComponentChange[]; edges: EdgeChange[] }) {
  const catalog = useQuery(catalogQuery())
  const kindLabel = (k: string) => catalog.data?.get(k)?.displayName ?? k
  if (!components.length && !edges.length)
    return <p className="text-ink-3 text-sm">This proposal changes nothing on the canvas.</p>
  return (
    <section className="space-y-2" aria-label="Changes">
      <h3 className="text-ink-3 text-2xs font-medium tracking-wide uppercase">Changes</h3>
      <ul className="space-y-2">
        {components.map((c) => (
          <li key={c.id} className="text-sm" data-change={c.kind}>
            <div className="flex items-baseline gap-2">
              <Glyph kind={c.kind} />
              <span className={cn('font-medium', c.kind === 'removed' && 'line-through')}>
                {c.name}
              </span>
              <span className="text-2xs text-ink-3 truncate">
                {kindLabel(c.componentKind)}
                {c.parentName && ` · in ${c.parentName}`}
              </span>
            </div>
            {c.fields.length > 0 && (
              <ul className="mt-1 ml-5 space-y-0.5">
                {c.fields.map((f) => (
                  <FieldLine key={f.path} f={f} />
                ))}
              </ul>
            )}
          </li>
        ))}
        {edges.map((e) => (
          <li key={e.id} className="flex items-baseline gap-2 text-sm" data-change={e.kind}>
            <Glyph kind={e.kind} />
            <span className={cn(e.kind === 'removed' && 'line-through')}>
              {e.fromName} → {e.toName}
            </span>
            {e.intent && <span className="text-2xs text-ink-3 font-mono">{e.intent}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Glyph({ kind }: { kind: DiffKind }) {
  const g = GLYPH[kind]
  return (
    <span className={cn('w-3 shrink-0 text-center font-mono font-semibold', g.cls)} title={g.word}>
      <span aria-hidden>{g.g}</span>
      <span className="sr-only">{g.word}</span>
    </span>
  )
}

const show = (v: unknown) =>
  v === undefined || v === null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v)

function FieldLine({ f }: { f: FieldChange }) {
  const label = f.path === '/parentId' ? 'parent' : f.path.replace(/^\/(overrides\/)?/, '')
  return (
    <li className="text-2xs flex flex-wrap items-baseline gap-1.5 font-mono">
      <span className="text-ink-2">{label}</span>
      <span className="text-ink-4 line-through">{show(f.before)}</span>
      <span className="text-ink-4">→</span>
      <span className="text-diff-changed-fg">{show(f.after)}</span>
    </li>
  )
}

/** Decided proposals: the server's diff (by handle), since the ops no longer apply to the head. */
function HandleChanges({ p }: { p: ProposalOut }) {
  const rows: [DiffKind, string][] = [
    ...p.diff.added.map((h) => ['added', h] as [DiffKind, string]),
    ...p.diff.changed.map((h) => ['changed', h] as [DiffKind, string]),
    ...Object.entries(p.diff.renamed).map(
      ([a, b]) => ['changed', `${a} → ${b}`] as [DiffKind, string],
    ),
    ...p.diff.removed.map((h) => ['removed', h] as [DiffKind, string]),
  ]
  if (!rows.length) return null
  return (
    <section className="space-y-2" aria-label="Changes">
      <h3 className="text-ink-3 text-2xs font-medium tracking-wide uppercase">Changes</h3>
      <ul className="space-y-1">
        {rows.map(([k, h]) => (
          <li key={`${k}-${h}`} className="flex items-baseline gap-2 font-mono text-xs">
            <Glyph kind={k} /> {h}
          </li>
        ))}
      </ul>
    </section>
  )
}

function OpenPrButton({ p }: { p: ProposalOut }) {
  const openPr = useOpenProposalPr(p)
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={openPr.isPending}
      onClick={() =>
        openPr.mutate(undefined, {
          onSuccess: (pull) =>
            toast.success(`Pull request #${pull.number} opened`, {
              description: pull.branch,
              action: pull.url
                ? { label: 'Open on GitHub', onClick: () => window.open(pull.url ?? '', '_blank') }
                : undefined,
            }),
          onError: (err) => toast.error(errorMessage(err), { description: fixHint(err) }),
        })
      }
    >
      <GitPullRequest /> {openPr.isPending ? 'Opening…' : 'Open PR'}
    </Button>
  )
}

function Decision({ p }: { p: ProposalOut }) {
  return (
    <section className="bg-sunken space-y-1 rounded-md px-3 py-2 text-xs">
      <p className="font-medium">
        {STATUS_LABEL[p.status]}
        {p.decidedAt && (
          <>
            {' '}
            <RelativeTime value={p.decidedAt} />
          </>
        )}
      </p>
      {p.decisionReason && <p className="text-ink-2">“{p.decisionReason}”</p>}
    </section>
  )
}

function RejectDialog({
  p,
  open,
  onOpenChange,
  onDone,
}: {
  p: ProposalOut
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const reject = useRejectProposal(p)
  const [reason, setReason] = useState('')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) return
    reject.mutate(reason.trim(), {
      onSuccess: () => {
        toast(`Rejected “${p.title}”`)
        onOpenChange(false)
        onDone()
      },
      onError: (err) => toast.error(errorMessage(err), { description: fixHint(err) }),
    })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Reject proposal</DialogTitle>
            <DialogDescription>
              Say why, so whoever proposed “{p.title}” can do better next time. Nothing changes on
              the canvas.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            aria-label="Reason"
            placeholder="e.g. We already have a queue for this."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={2000}
            autoFocus
            rows={3}
          />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!reason.trim() || reject.isPending}
            >
              {reject.isPending ? 'Rejecting…' : 'Reject proposal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

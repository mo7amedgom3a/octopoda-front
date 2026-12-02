import { useNavigate } from '@tanstack/react-router'
import { ShieldCheck, Wrench } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { RelativeTime } from '@/components/data'
import { ConfirmDialog, ErrorState, errorMessage } from '@/components/feedback'
import { StatusBadge } from '@/components/status'
import { isApiError } from '@/shared/api/errors'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet'
import { Skeleton } from '@/shared/ui/skeleton'
import { Textarea } from '@/shared/ui/textarea'
import { usePermission } from '@/shared/auth/permissions'
import { useDisplayGraph } from '@/stores/graph'

import { useFinding } from '../api/hooks'
import { useFixFinding, useRevokeWaiver, useWaiveFinding } from '../api/mutations'
import { hasOneClickFix, planFix } from '../lib/fixes'
import { findingLocation, findingStatus } from '../lib/presentation'
import { FixDialog } from './FixDialog'
import { TargetLink } from './TargetLink'

/**
 * One finding (`?finding=`): what the tool saw, where, its waiver, and the actions. A fix is a
 * proposal (`POST /findings/{f}/fix`), so Review opens the FE-06 ghost diff.
 */
export function FindingSheet({
  arcId,
  findingId,
  archived = false,
  onClose,
}: {
  arcId: string
  findingId: string | undefined
  /** Archived architectures are read-only: no waivers, no fixes. */
  archived?: boolean
  onClose: () => void
}) {
  const query = useFinding(findingId)
  const graph = useDisplayGraph()
  const navigate = useNavigate()
  const canWaive = usePermission('waive') && !archived
  const canFix = usePermission('fix') && !archived
  const waive = useWaiveFinding(findingId ?? '')
  const revoke = useRevokeWaiver(findingId ?? '')
  const fix = useFixFinding(arcId)

  const [reason, setReason] = useState('')
  const [expiry, setExpiry] = useState('')
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [fixOpen, setFixOpen] = useState(false)

  const finding = query.data
  const component = finding?.componentId ? graph?.components[finding.componentId] : undefined
  const plan = finding
    ? planFix(finding, component?.overrides ?? {}, component?.kind ?? null)
    : null
  const waiver = finding?.waiver ?? null
  const status = finding ? findingStatus(finding) : null
  const dueDate = new Date().toISOString().slice(0, 10)

  function submitWaive() {
    const text = reason.trim()
    if (!text) return
    waive.mutate(
      { reason: text, expiresAt: expiry ? new Date(`${expiry}T23:59:59Z`).toISOString() : null },
      {
        onSuccess: () => {
          toast.success('Finding waived')
          setReason('')
          setExpiry('')
        },
      },
    )
  }

  function submitFix(title: string) {
    if (!finding || !plan) return
    fix.mutate(
      { findingId: finding.id, title, ops: plan.ops },
      {
        onSuccess: (reference) => {
          toast.success('Proposal ready to review')
          setFixOpen(false)
          onClose()
          void navigate({
            to: '/architectures/$architectureId',
            params: { architectureId: arcId },
            search: { proposal: reference.proposalId },
          })
        },
      },
    )
  }

  return (
    <Sheet open={Boolean(findingId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto sm:max-w-[520px]"
        aria-describedby={undefined}
      >
        {!findingId ? null : query.isError ? (
          <div className="p-4">
            <ErrorState compact error={query.error} onRetry={() => void query.refetch()} />
          </div>
        ) : query.isPending || !finding ? (
          <div className="space-y-3 p-4" aria-busy="true">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        ) : (
          <div className="space-y-5 p-4">
            <SheetHeader className="gap-2">
              <div className="flex items-start gap-2">
                <StatusBadge kind="severity" value={finding.severity} />
                <SheetTitle className="text-base leading-6">{finding.title}</SheetTitle>
              </div>
              <SheetDescription className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs">{finding.ruleId}</span>
                <span>· {finding.tool}</span>
                {status && status.tone !== 'open' && (
                  <Badge variant="secondary">{status.label}</Badge>
                )}
              </SheetDescription>
            </SheetHeader>

            <dl className="text-2xs grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <dt className="text-ink-4">Target</dt>
                <dd>
                  <TargetLink arcId={arcId} componentId={finding.componentId} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-4">Location</dt>
                <dd className="text-ink-2 font-mono">{findingLocation(finding) ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-ink-4">First seen</dt>
                <dd className="text-ink-2">
                  <RelativeTime value={finding.firstSeenAt} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-4">Last seen</dt>
                <dd className="text-ink-2">
                  <RelativeTime value={finding.lastSeenAt} />
                </dd>
              </div>
            </dl>

            <section className="space-y-1.5">
              <p className="text-2xs text-ink-4 font-medium tracking-wide uppercase">What it found</p>
              <p className="text-ink-2 text-sm whitespace-pre-wrap">{finding.message}</p>
              {finding.frameworks.length > 0 && (
                <p className="text-2xs text-ink-4">{finding.frameworks.join(' · ')}</p>
              )}
            </section>

            <section className="space-y-2" data-testid="finding-waiver">
              <p className="text-2xs text-ink-4 font-medium tracking-wide uppercase">Waiver</p>
              {waiver ? (
                <div className="bg-sunken space-y-1 rounded-lg border p-3">
                  <p className="text-sm">{waiver.reason}</p>
                  <p className="text-2xs text-ink-3">
                    Waived by <span className="font-mono">{waiver.waivedBy.slice(0, 8)}…</span> ·{' '}
                    <RelativeTime value={waiver.createdAt} />
                    {waiver.expiresAt && <> · expires {waiver.expiresAt.slice(0, 10)}</>}
                  </p>
                  {canWaive && (
                    <Button
                      variant="destructive"
                      size="xs"
                      onClick={() => setConfirmRevoke(true)}
                      disabled={revoke.isPending}
                    >
                      Revoke waiver
                    </Button>
                  )}
                </div>
              ) : canWaive ? (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <Label htmlFor="waive-reason">Reason</Label>
                    <Textarea
                      id="waive-reason"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Why is this finding acceptable for now?"
                      className="min-h-16 text-sm"
                      maxLength={500}
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="waive-expiry">Expires (optional)</Label>
                      <Input
                        id="waive-expiry"
                        type="date"
                        min={dueDate}
                        value={expiry}
                        onChange={(event) => setExpiry(event.target.value)}
                        className="h-8 w-40 text-sm"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={submitWaive}
                      disabled={waive.isPending || reason.trim().length < 3}
                    >
                      <ShieldCheck className="size-3.5" />
                      {waive.isPending ? 'Waiving…' : 'Waive finding'}
                    </Button>
                  </div>
                  {waive.error != null && (
                    <p role="alert" className="text-diff-removed-fg text-xs">
                      {errorMessage(waive.error)}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-2xs text-ink-4">Waiving needs the engineer role.</p>
              )}
            </section>

            <section className="space-y-2" data-testid="finding-fix">
              <p className="text-2xs text-ink-4 font-medium tracking-wide uppercase">Fix</p>
              {!hasOneClickFix(finding.ruleId) ? (
                <p className="text-2xs text-ink-3">
                  No one-click fix for this rule. Edit the component on the canvas, or ask the
                  Security agent for a proposal.
                </p>
              ) : !component ? (
                <p className="text-2xs text-ink-3">
                  This component is no longer in the live graph, so there is nothing to change.
                </p>
              ) : !plan ? (
                <p className="text-2xs text-ink-3">
                  The live graph already has this fix.
                </p>
              ) : canFix ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setFixOpen(true)}>
                    <Wrench className="size-3.5" />
                    Propose fix
                  </Button>
                  <span className="text-2xs text-ink-3">
                    {plan.changes.length} change{plan.changes.length === 1 ? '' : 's'} · becomes a
                    proposal
                  </span>
                </div>
              ) : (
                <p className="text-2xs text-ink-4">Proposing a fix needs the engineer role.</p>
              )}
            </section>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}
      </SheetContent>

      {fixOpen && finding && plan && (
        <FixDialog
          finding={finding}
          plan={plan}
          submitting={fix.isPending}
          error={fix.error}
          onClose={() => setFixOpen(false)}
          onSubmit={submitFix}
        />
      )}

      <ConfirmDialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title="Revoke the waiver?"
        description="The finding becomes open again."
        confirmLabel="Revoke waiver"
        onConfirm={() =>
          revoke.mutate(undefined, {
            onSuccess: () => toast.success('Waiver revoked'),
            onError: (error) =>
              toast.error(isApiError(error) ? error.message : 'The waiver was not revoked.'),
          })
        }
      />
    </Sheet>
  )
}

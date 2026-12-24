import { useQuery } from '@tanstack/react-query'
import { ArrowDownToLine, ArrowUpFromLine, GitPullRequest, Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'

import { errorMessage } from '@/components/feedback'
import type { SyncStateOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Label } from '@/shared/ui/label'
import { Switch } from '@/shared/ui/switch'

import { usePushNow, useUpdateSyncSettings } from '../api/mutations'
import { syncStateQuery } from '../api/queries'
import { autoApplyView, shortSha, stateStyle } from '../lib/sync'

/** Two-way sync at a glance: where each side stands, the rolling PR, the toggles, "Push now". */
export function SyncStateCard({ architectureId }: { architectureId: string }) {
  const { data: state, isLoading, error } = useQuery(syncStateQuery(architectureId))
  if (isLoading) return <p className="text-ink-3 text-sm">Reading the sync state…</p>
  if (error) return <p className="text-danger text-sm">Could not read the sync state.</p>
  if (!state) return null
  return <SyncStateView architectureId={architectureId} state={state} />
}

export function SyncStateView({
  architectureId,
  state,
}: {
  architectureId: string
  state: SyncStateOut
}) {
  const style = stateStyle(state.state)
  const outcome = autoApplyView(state.autoApply)
  const canPush = usePermission('export')
  const canManage = usePermission('bind-repo')
  const push = usePushNow(architectureId)
  const settings = useUpdateSyncSettings(architectureId)
  const repository = state.repository
  const pull = state.syncPullRequest

  const onPush = () =>
    push.mutate(undefined, {
      onSuccess: () => toast.success('Pushing the head version to the sync branch'),
      onError: (e) => toast.error(errorMessage(e)),
    })
  const toggle = (field: 'autoPush' | 'autoApply', value: boolean) =>
    settings.mutate(
      { [field]: value },
      {
        onSuccess: () =>
          toast.success(
            field === 'autoPush'
              ? `Auto-push ${value ? 'on' : 'off'}`
              : `Auto-apply ${value ? 'on' : 'off'}`,
          ),
        onError: (e) => toast.error(errorMessage(e)),
      },
    )

  return (
    <section
      className="border-border-subtle space-y-4 rounded-lg border p-4"
      data-testid="git-sync-state"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-2 font-medium">
            Two-way sync
            <span
              className={cn('text-2xs rounded-full px-2 py-0.5 font-medium', style.chip)}
              data-testid="git-state-badge"
            >
              {style.label}
            </span>
          </h2>
          <p className="text-ink-3 text-sm">{style.hint}</p>
        </div>
        {canPush && (
          <Button size="sm" variant="outline" onClick={onPush} disabled={push.isPending}>
            {push.isPending ? (
              <Loader2 className="mr-1 size-3.5 animate-spin" />
            ) : (
              <Upload className="mr-1 size-3.5" />
            )}
            Push now
          </Button>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-3 text-2xs flex items-center gap-1 uppercase">
            <ArrowUpFromLine className="size-3" aria-hidden /> Platform → git
          </dt>
          <dd>
            head {state.head?.seq != null ? `v${state.head.seq}` : '—'} · last pushed{' '}
            {state.lastExported ? (
              <span className="font-mono text-xs">{shortSha(state.lastExportedSha)}</span>
            ) : (
              'never'
            )}
          </dd>
        </div>
        <div>
          <dt className="text-ink-3 text-2xs flex items-center gap-1 uppercase">
            <ArrowDownToLine className="size-3" aria-hidden /> Git → platform
          </dt>
          <dd>
            {repository.branch} at{' '}
            <span className="font-mono text-xs">{shortSha(state.branchSha)}</span> · last imported{' '}
            <span className="font-mono text-xs">{shortSha(state.lastImportedSha)}</span>
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-ink-3 text-2xs uppercase">Managed folder</dt>
          <dd>
            <span className="font-mono text-xs">{repository.managedPath}/</span>
            <span className="text-ink-3"> · the platform writes only here, on </span>
            <span className="font-mono text-xs">{repository.syncBranch}</span>
          </dd>
        </div>
      </dl>

      {pull && (
        <p className="flex items-center gap-2 text-sm" data-testid="git-sync-pr">
          <GitPullRequest className="size-4" aria-hidden />
          {pull.url ? (
            <a className="text-ink underline" href={pull.url} target="_blank" rel="noreferrer">
              Sync pull request #{pull.number}
            </a>
          ) : (
            <span>Sync pull request on {pull.branch}</span>
          )}
          <span className="text-ink-3 text-2xs">{pull.state}</span>
        </p>
      )}

      {outcome && (
        <div
          role={outcome.status === 'conflict' ? 'alert' : undefined}
          className={cn(
            'rounded-md border px-3 py-2 text-sm',
            outcome.status === 'conflict'
              ? 'border-diff-removed/40 bg-diff-removed-bg text-diff-removed-fg'
              : outcome.status === 'applied'
                ? 'border-diff-added/40 bg-diff-added-bg text-diff-added-fg'
                : 'bg-sunken text-ink-2',
          )}
          data-testid="git-auto-apply"
        >
          <p>{outcome.text}</p>
          {outcome.proposals.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-2">
              {outcome.proposals.map((id) => (
                <a
                  key={id}
                  className="underline"
                  href={`/architectures/${architectureId}?proposal=${encodeURIComponent(id)}`}
                >
                  Review {id}
                </a>
              ))}
            </p>
          )}
          {outcome.paths.length > 0 && (
            <p className="mt-1 font-mono text-xs">{outcome.paths.slice(0, 6).join(', ')}</p>
          )}
        </div>
      )}

      {state.ownCode && state.ownCode.length > 0 && <OwnCodeList changes={state.ownCode} />}

      <div className="flex flex-wrap gap-6">
        <Toggle
          id="git-auto-push"
          label="Auto-push applied versions"
          checked={repository.autoPush}
          disabled={!canManage || settings.isPending}
          onChange={(value) => toggle('autoPush', value)}
        />
        <Toggle
          id="git-auto-apply"
          label="Auto-apply clean merges"
          checked={repository.autoApply}
          disabled={!canManage || settings.isPending}
          onChange={(value) => toggle('autoApply', value)}
        />
      </div>
      <p className="text-ink-3 text-2xs">
        A merge to {repository.branch} that changes only what the platform has not touched since the
        last push is applied as a new version. Anything else becomes a proposal for a person.
        {!canManage && ' An admin changes these settings.'}
      </p>
    </section>
  )
}

/** Accepted changes to resources the person's own Terraform defines: they make them there. */
function OwnCodeList({ changes }: { changes: NonNullable<SyncStateOut['ownCode']> }) {
  return (
    <div className="bg-sunken rounded-md border px-3 py-2 text-sm" data-testid="git-own-code">
      <p className="font-medium">To change in your own Terraform ({changes.length})</p>
      <p className="text-ink-3 text-xs">
        These changes were accepted here, but your own files define the resources. Octopoda does not
        edit those files. An entry goes away once the branch holds the change.
      </p>
      <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto text-xs">
        {changes.map((change) => (
          <li key={`${change.root}:${change.address}`} className="break-words">
            <span className="font-mono">{change.address}</span>
            {change.action === 'delete' ? (
              <span className="text-ink-3"> · remove it</span>
            ) : (
              change.settings.map((setting) => (
                <span key={setting.key} className="text-ink-3 block pl-3">
                  {setting.key} ={' '}
                  {setting.value == null ? (
                    '(value not shown)'
                  ) : (
                    <span className="font-mono">{setting.value}</span>
                  )}
                </span>
              ))
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Toggle({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  disabled: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
    </div>
  )
}

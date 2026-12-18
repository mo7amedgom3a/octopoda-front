import Editor from '@monaco-editor/react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Check,
  FileCode2,
  GitBranch,
  Loader2,
  Pencil,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { EmptyState, ErrorState, errorMessage } from '@/components/feedback'
import { applyOctoTheme, monaco } from '@/features/dsl-editor'
import { bindingQuery, usePushNow } from '@/features/git'
import type { TerraformCodeOut, TerraformCodesOut } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import {
  terraformCodeDiffQuery,
  terraformCodeQuery,
  useApproveCode,
  useEditCode,
  useRejectCode,
  type CodeAuthor,
  type GenerateMode,
} from '../api'
import {
  approveBlocker,
  authorText,
  changedFiles,
  codeStepsText,
  diagnostics,
  filesMap,
  location,
  patchLines,
  pendingCode,
  planCountsText,
  verdict,
  type PatchLineKind,
} from '../lib/code'

/**
 * Review agent-written Terraform: the draft (or the code in force), its sandbox verdict and
 * contract check, a diff against the approved revision / the static render / its parent, the
 * files (editable), the revision history, and Approve / Reject / Generate.
 */
export function CodeReview({
  architectureId,
  codes,
  author,
}: {
  architectureId: string
  codes: TerraformCodesOut | undefined
  author: CodeAuthor
}) {
  const draft = pendingCode(codes)
  const approved = codes?.approved ?? null
  const [selected, setSelected] = useState<string | null>(null)
  const fallback = draft ?? approved ?? codes?.latest ?? null
  const summary =
    (selected && (codes?.history ?? []).find((code) => code.id === selected)) ||
    (selected === approved?.id ? approved : null) ||
    fallback

  if (!summary) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState
          icon={FileCode2}
          title="No agent-written Terraform yet"
          description="The Terraform author writes every module from the architecture, checks it against the platform contract, and runs fmt, init, validate, tflint and plan in the sandbox, repairing what fails. You review the diff and approve it before it replaces the static render."
        />
        <GenerateBar author={author} hasCode={false} />
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-col gap-3" data-testid="code-review">
      {draft && approved && (
        <div className="flex gap-1" role="group" aria-label="Which revision">
          <Button
            size="xs"
            variant={summary.id === draft.id ? 'secondary' : 'ghost'}
            onClick={() => setSelected(draft.id)}
          >
            Draft to review
          </Button>
          <Button
            size="xs"
            variant={summary.id === approved.id ? 'secondary' : 'ghost'}
            onClick={() => setSelected(approved.id)}
          >
            Code in force
          </Button>
        </div>
      )}
      <Revision
        key={summary.id}
        architectureId={architectureId}
        codeId={summary.id}
        hasApproved={approved !== null}
        history={codes?.history ?? []}
        onSelect={setSelected}
      />
      <div className="border-border border-t pt-3">
        <GenerateBar author={author} hasCode />
      </div>
    </div>
  )
}

function Revision({
  architectureId,
  codeId,
  hasApproved,
  history,
  onSelect,
}: {
  architectureId: string
  codeId: string
  hasApproved: boolean
  history: TerraformCodeOut[]
  onSelect: (id: string) => void
}) {
  const query = useQuery(terraformCodeQuery(architectureId, codeId))
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  const code = query.data
  if (!code) return <p className="text-ink-3 text-sm">Loading revision…</p>
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <RevisionHeader code={code} />
      {code.stale && (
        <div className="border-amber-solid/40 bg-amber-bg/40 text-ink-2 flex items-start gap-2 rounded-sm border p-2 text-sm">
          <AlertTriangle className="text-amber-fg mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            The architecture changed since this code (revision {code.baseRevision} →{' '}
            {code.headRevision}). Exports use the static render until an updated revision is
            approved. Generate an update below.
          </span>
        </div>
      )}
      <Tabs defaultValue="diff" className="min-h-0">
        <TabsList>
          <TabsTrigger value="diff">Diff</TabsTrigger>
          <TabsTrigger value="files">Files ({code.fileCount})</TabsTrigger>
          <TabsTrigger value="checks">Checks</TabsTrigger>
          <TabsTrigger value="history">History ({history.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="diff">
          <DiffPanel architectureId={architectureId} code={code} hasApproved={hasApproved} />
        </TabsContent>
        <TabsContent value="files">
          <FilesPanel architectureId={architectureId} code={code} onSaved={onSelect} />
        </TabsContent>
        <TabsContent value="checks">
          <ChecksPanel code={code} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryPanel history={history} current={code.id} onSelect={onSelect} />
        </TabsContent>
      </Tabs>
      <Actions architectureId={architectureId} code={code} />
    </div>
  )
}

const VERDICT_STYLE = {
  passed: 'text-diff-added-fg',
  failed: 'text-diff-removed-fg',
  unverified: 'text-ink-3',
} as const

function RevisionHeader({ code }: { code: TerraformCodeOut }) {
  const steps = codeStepsText(code.validation)
  const counts = planCountsText(code.validation)
  const state = verdict(code)
  const verifying = code.status === 'draft' && !code.validation.verified && !code.validation.skipped
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={code.status === 'approved' ? 'default' : 'outline'}>{code.status}</Badge>
        <span className="text-ink-4 text-2xs font-mono">{code.id}</span>
        <span className="text-ink-4 text-2xs">
          {authorText(code)} · {new Date(code.createdAt).toLocaleString()} · {code.fileCount} files
          · {code.contract.covered}/{code.contract.components} components
        </span>
      </div>
      {code.summary && <p className="text-ink-2 text-sm">{code.summary}</p>}
      <p className={cn('text-xs', VERDICT_STYLE[state])} data-testid="code-validation">
        {verifying ? (
          <span className="inline-flex items-center gap-1">
            <Loader2 className="size-3 animate-spin" aria-hidden /> Verifying in the sandbox…
          </span>
        ) : steps ? (
          <>
            Sandbox: {steps}
            {counts && <span className="font-mono"> · plan {counts}</span>}
            {state === 'passed' ? ' — passed' : ' — failed'}
            {code.validation.repairs ? ` after ${code.validation.repairs} repair(s)` : ''}
          </>
        ) : (
          `Not verified${code.validation.skipped ? `: ${code.validation.skipped}` : ''}.`
        )}
      </p>
    </div>
  )
}

const LINE_STYLE: Record<PatchLineKind, string> = {
  add: 'bg-diff-added-bg text-diff-added-fg',
  remove: 'bg-diff-removed-bg text-diff-removed-fg',
  hunk: 'text-ink-4 bg-surface-2',
  meta: 'text-ink-4',
  context: 'text-ink-2',
}

function DiffPanel({
  architectureId,
  code,
  hasApproved,
}: {
  architectureId: string
  code: TerraformCodeOut
  hasApproved: boolean
}) {
  const initial = code.status !== 'approved' && hasApproved ? 'approved' : 'static'
  const [against, setAgainst] = useState(initial)
  const query = useQuery(terraformCodeDiffQuery(architectureId, code.id, against))
  const changed = (query.data?.files ?? []).filter((file) => file.status !== 'unchanged')
  const [open, setOpen] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-2" data-testid="code-diff">
      <div className="flex items-center gap-2">
        <span className="text-ink-3 text-xs">Compare with</span>
        <Select value={against} onValueChange={setAgainst}>
          <SelectTrigger className="h-7 w-[200px] text-xs" aria-label="Compare with">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {hasApproved && code.status !== 'approved' && (
              <SelectItem value="approved">Code in force</SelectItem>
            )}
            <SelectItem value="static">Static render</SelectItem>
            {code.parentId && <SelectItem value="parent">Previous revision</SelectItem>}
          </SelectContent>
        </Select>
        {query.data && (
          <span className="text-2xs ml-auto font-mono">
            <span className="text-diff-added-fg">+{query.data.added}</span>{' '}
            <span className="text-diff-removed-fg">−{query.data.removed}</span> in {changed.length}{' '}
            file(s)
          </span>
        )}
      </div>
      {query.isError && <p className="text-diff-removed-fg text-sm">{errorMessage(query.error)}</p>}
      {query.isPending && <p className="text-ink-3 text-sm">Computing the diff…</p>}
      {query.data && changed.length === 0 && <p className="text-ink-3 text-sm">No differences.</p>}
      <ul className="flex flex-col gap-1">
        {changed.map((file) => (
          <li key={file.path} className="border-border rounded-sm border">
            <button
              type="button"
              className="hover:bg-surface-2 flex w-full items-center gap-2 px-2 py-1 text-left"
              onClick={() => setOpen(open === file.path ? null : file.path)}
              aria-expanded={open === file.path}
            >
              <Badge variant="outline" className="text-2xs">
                {file.status}
              </Badge>
              <span className="truncate font-mono text-xs">{file.path}</span>
              <span className="text-2xs ml-auto shrink-0 font-mono">
                <span className="text-diff-added-fg">+{file.added}</span>{' '}
                <span className="text-diff-removed-fg">−{file.removed}</span>
              </span>
            </button>
            {open === file.path && (
              <pre className="border-border max-h-96 overflow-auto border-t text-xs leading-5">
                {patchLines(file.patch).map((line, index) => (
                  <div key={index} className={cn('px-2 whitespace-pre', LINE_STYLE[line.kind])}>
                    {line.text || ' '}
                  </div>
                ))}
              </pre>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function useMonacoTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const observer = new MutationObserver(() => {
      applyOctoTheme(monaco)
      setDark(document.documentElement.classList.contains('dark'))
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark ? 'octo-dark' : 'octo-light'
}

function languageOf(path: string): string {
  if (path.endsWith('.md')) return 'markdown'
  if (path.endsWith('.json')) return 'json'
  return 'hcl'
}

function FilesPanel({
  architectureId,
  code,
  onSaved,
}: {
  architectureId: string
  code: TerraformCodeOut
  onSaved: (id: string) => void
}) {
  const original = useMemo(() => filesMap(code), [code])
  const paths = useMemo(() => Object.keys(original).sort(), [original])
  const [path, setPath] = useState<string | null>(paths[0] ?? null)
  const [editing, setEditing] = useState(false)
  const [edited, setEdited] = useState<Record<string, string>>(original)
  const edit = useEditCode(architectureId)
  const canEdit = usePermission('propose')
  const theme = useMonacoTheme()
  const current = path ?? paths[0] ?? null
  const dirty = changedFiles(original, edited)

  const save = () => {
    if (!dirty) return
    edit.mutate(
      { codeId: code.id, files: dirty },
      {
        onSuccess: (next) => {
          toast.success('Saved as a new draft. It is being verified in the sandbox.')
          setEditing(false)
          onSaved(next.id)
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  return (
    <div className="flex flex-col gap-2" data-testid="code-files">
      <div className="flex items-center gap-2">
        <Select value={current ?? ''} onValueChange={setPath}>
          <SelectTrigger className="h-7 min-w-0 flex-1 font-mono text-xs" aria-label="File">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {paths.map((item) => (
              <SelectItem key={item} value={item} className="font-mono text-xs">
                {item}
                {editing && edited[item] !== original[item] ? ' •' : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!editing ? (
          <Button
            size="xs"
            variant="outline"
            disabled={!canEdit || code.status === 'rejected' || code.status === 'superseded'}
            onClick={() => {
              setEdited(original)
              setEditing(true)
            }}
          >
            <Pencil aria-hidden /> Edit
          </Button>
        ) : (
          <>
            <Button size="xs" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="xs" disabled={!dirty || edit.isPending} onClick={save}>
              {edit.isPending && <Loader2 className="animate-spin" aria-hidden />}
              Save as draft
            </Button>
          </>
        )}
      </div>
      <div className="border-border h-[420px] overflow-hidden rounded-sm border">
        {current && (
          <Editor
            path={`code/${code.id}/${current}`}
            language={languageOf(current)}
            value={editing ? (edited[current] ?? '') : (original[current] ?? '')}
            theme={theme}
            beforeMount={() => applyOctoTheme(monaco)}
            onChange={(value) => {
              if (editing) setEdited((prev) => ({ ...prev, [current]: value ?? '' }))
            }}
            loading={<p className="text-ink-3 p-4 text-sm">Loading editor…</p>}
            options={{
              readOnly: !editing,
              minimap: { enabled: false },
              fontSize: 12,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        )}
      </div>
    </div>
  )
}

function ChecksPanel({ code }: { code: TerraformCodeOut }) {
  const issues = code.contract.issues ?? []
  const diags = diagnostics(code.validation)
  const findings = code.validation.findings ?? []
  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="code-checks">
      <section>
        <h4 className="mb-1 text-xs font-medium">
          Contract {code.contract.passed ? '✓' : '✗'} ({code.contract.covered}/
          {code.contract.components} components covered)
        </h4>
        {issues.length === 0 ? (
          <p className="text-ink-3 text-xs">No contract issues.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {issues.map((issue, index) => (
              <li key={index} className="flex items-start gap-2">
                <Badge variant={issue.severity === 'error' ? 'destructive' : 'secondary'}>
                  {issue.code}
                </Badge>
                <span>
                  {issue.message}{' '}
                  <span className="text-ink-4 font-mono text-xs">
                    {location(issue.file, issue.line)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h4 className="mb-1 text-xs font-medium">Sandbox diagnostics</h4>
        {diags.length === 0 ? (
          <p className="text-ink-3 text-xs">None.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {diags.map((diag, index) => (
              <li key={index} className="flex items-start gap-2">
                <Badge variant={diag.severity === 'error' ? 'destructive' : 'secondary'}>
                  {diag.severity}
                </Badge>
                <span>
                  {diag.summary}{' '}
                  <span className="text-ink-4 font-mono text-xs">
                    {location(diag.file, diag.line)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h4 className="mb-1 text-xs font-medium">Security findings (Checkov, not gating)</h4>
        {findings.length === 0 ? (
          <p className="text-ink-3 text-xs">None.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {findings.map((finding, index) => (
              <li key={index} className="flex items-start gap-2">
                <Badge variant="secondary">{String(finding.severity ?? 'info')}</Badge>
                <span>
                  {String(finding.title ?? finding.ruleId ?? 'Finding')}{' '}
                  <span className="text-ink-4 font-mono text-xs">
                    {location(
                      typeof finding.file === 'string' ? finding.file : null,
                      typeof finding.line === 'number' ? finding.line : null,
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function HistoryPanel({
  history,
  current,
  onSelect,
}: {
  history: TerraformCodeOut[]
  current: string
  onSelect: (id: string) => void
}) {
  if (history.length === 0) return <p className="text-ink-3 text-sm">No revisions yet.</p>
  return (
    <ul className="flex flex-col gap-1" data-testid="code-history">
      {history.map((code) => (
        <li key={code.id}>
          <button
            type="button"
            onClick={() => onSelect(code.id)}
            className={cn(
              'hover:bg-surface-2 flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs',
              code.id === current && 'bg-surface-2',
            )}
          >
            <Badge variant={code.status === 'approved' ? 'default' : 'outline'}>
              {code.status}
            </Badge>
            <span className="font-mono">{code.id}</span>
            <span className="text-ink-3">{authorText(code)}</span>
            <span className={cn('ml-auto', VERDICT_STYLE[verdict(code)])}>
              {planCountsText(code.validation) ?? verdict(code)}
            </span>
            <span className="text-ink-4">rev {code.baseRevision}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Actions({ architectureId, code }: { architectureId: string; code: TerraformCodeOut }) {
  const approve = useApproveCode(architectureId)
  const reject = useRejectCode(architectureId)
  const canApprove = usePermission('propose')
  const binding = useQuery(bindingQuery(architectureId))
  const push = usePushNow(architectureId)
  const blocker = approveBlocker(code)

  if (code.status === 'approved') {
    if (!binding.data) return null
    return (
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={push.isPending}
          onClick={() =>
            push.mutate(undefined, {
              onSuccess: () => toast.success('Export started: a pull request will follow.'),
              onError: (error) => toast.error(errorMessage(error)),
            })
          }
        >
          {push.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <GitBranch aria-hidden />
          )}
          Push to git
        </Button>
        <span className="text-ink-3 text-xs">
          {binding.data.autoPush
            ? 'Auto-push is on: approving pushed this code to git.'
            : 'Auto-push is off: push to open a pull request with this code.'}
        </span>
      </div>
    )
  }
  if (code.status !== 'draft') return null

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        disabled={!canApprove || blocker !== null || approve.isPending}
        title={blocker ?? undefined}
        onClick={() =>
          approve.mutate(code.id, {
            onSuccess: () =>
              toast.success(
                !binding.data
                  ? 'Approved. Exports and the code view now use this code.'
                  : binding.data.autoPush
                    ? 'Approved. It is being pushed to git: a pull request will follow.'
                    : 'Approved. Exports now use this code; push to git to open a pull request.',
              ),
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      >
        {approve.isPending ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <Check aria-hidden />
        )}
        Approve
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={!canApprove || reject.isPending}
        onClick={() =>
          reject.mutate(code.id, { onError: (error) => toast.error(errorMessage(error)) })
        }
      >
        <X aria-hidden /> Reject
      </Button>
      {blocker && <span className="text-ink-3 text-xs">{blocker}</span>}
    </div>
  )
}

function GenerateBar({ author, hasCode }: { author: CodeAuthor; hasCode: boolean }) {
  const [request, setRequest] = useState('')
  const [mode, setMode] = useState<GenerateMode>(hasCode ? 'update' : 'full')
  const canGenerate = usePermission('agent')
  const busy = author.running || author.starting
  return (
    <div className="flex items-center gap-2">
      <Input
        value={request}
        onChange={(event) => setRequest(event.target.value)}
        placeholder="Instructions for the author (optional)"
        aria-label="Instructions for the author"
        className="h-7 text-sm"
        disabled={!canGenerate || busy}
      />
      {hasCode && (
        <Select value={mode} onValueChange={(value) => setMode(value as GenerateMode)}>
          <SelectTrigger className="h-7 w-[120px] text-xs" aria-label="Mode">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="update">Update</SelectItem>
            <SelectItem value="full">Rewrite all</SelectItem>
          </SelectContent>
        </Select>
      )}
      <Button
        size="sm"
        variant={hasCode ? 'outline' : 'default'}
        disabled={!canGenerate || busy}
        onClick={() => author.start({ mode: hasCode ? mode : 'full', request })}
        data-testid="code-generate"
      >
        {busy ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : hasCode ? (
          <RefreshCw aria-hidden />
        ) : (
          <Sparkles aria-hidden />
        )}
        {author.running ? 'Writing…' : hasCode ? 'Generate' : 'Write Terraform'}
      </Button>
    </div>
  )
}

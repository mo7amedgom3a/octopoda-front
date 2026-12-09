import Editor, { DiffEditor, type OnMount } from '@monaco-editor/react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ChevronRight, Folder, FolderOpen, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { ErrorState } from '@/components/feedback'
import { applyOctoTheme, monaco } from '@/features/dsl-editor'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

import { liveTerraformQuery, terraformModuleQuery, type TerraformSource } from '../api/preview'
import {
  buildFileTree,
  changedFolders,
  changedLines,
  defaultFile,
  fileStatuses,
  type FileNode,
  type FileStatus,
} from '../lib/files'
import { registerHcl } from '../monaco/hcl'
import { ExportButton } from './ExportButton'
import { TerraformIcon } from './TerraformIcon'

/** How long changed lines stay highlighted after the live module moves. */
const FLASH_MS = 6_000

const EDITOR_OPTIONS = {
  readOnly: true,
  fontFamily: "'Geist Mono Variable', ui-monospace, monospace",
  fontSize: 13,
  lineHeight: 20,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  renderLineHighlight: 'line',
  tabSize: 2,
  insertSpaces: true,
  wordWrap: 'off',
  padding: { top: 12, bottom: 12 },
  automaticLayout: true,
  overviewRulerLanes: 0,
  'semanticHighlighting.enabled': false,
} as const

interface LiveChange {
  revision: number
  statuses: Map<string, FileStatus>
  lines: Map<string, number[]>
  at: number
}

/**
 * The read-only Terraform module: file tree (folders included), file tabs and Monaco.
 *
 * - `live` follows the head: every graph change re-renders the tree; changed files get a dot and
 *   changed lines flash, while the open file, tabs and folders stay as they were.
 * - `proposal` shows what a proposal would change: a diff editor against the head per file.
 * - `version` is a frozen version (Versions preview dialog, Terraform page picker).
 */
export function TerraformModuleView({
  architectureId,
  source,
  open = true,
  className = '',
}: {
  architectureId: string
  source: TerraformSource
  open?: boolean
  className?: string
}) {
  const versionQuery = useQuery({
    ...terraformModuleQuery(architectureId, source.kind === 'version' ? source.versionId : ''),
    enabled: open && source.kind === 'version',
  })
  const liveQuery = useQuery({
    ...liveTerraformQuery(architectureId, source.kind === 'proposal' ? source.proposalId : undefined),
    enabled: open && source.kind !== 'version',
  })
  // A proposal is shown against the head it would change.
  const headQuery = useQuery({
    ...liveTerraformQuery(architectureId),
    enabled: open && source.kind === 'proposal',
  })
  const query = source.kind === 'version' ? versionQuery : liveQuery

  const [selected, setSelected] = useState<string | null>(null)
  const [openTabs, setOpenTabs] = useState<string[]>([])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [liveChange, setLiveChange] = useState<LiveChange | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null)
  const previous = useRef<{ hash: string; files: { path: string; content: string }[] } | null>(null)

  const files = useMemo(() => query.data?.files ?? [], [query.data])
  const headFiles = useMemo(() => headQuery.data?.files ?? [], [headQuery.data])

  // Live: compare each new render with the one on screen, and remember what moved.
  useEffect(() => {
    if (source.kind !== 'live' || !query.data) return
    const before = previous.current
    previous.current = { hash: query.data.bundleHash, files: query.data.files }
    if (!before || before.hash === query.data.bundleHash) return
    const statuses = fileStatuses(before.files, query.data.files)
    if (statuses.size === 0) return
    const old = new Map(before.files.map((file) => [file.path, file.content]))
    const lines = new Map<string, number[]>()
    for (const file of query.data.files) {
      if (statuses.has(file.path)) lines.set(file.path, changedLines(old.get(file.path) ?? '', file.content))
    }
    setLiveChange({ revision: query.data.revision ?? 0, statuses, lines, at: Date.now() })
    setNow(Date.now())
  }, [source.kind, query.data])

  // Changed lines fade after FLASH_MS; the file dots stay until the next change.
  useEffect(() => {
    if (!liveChange) return
    const timer = setTimeout(() => setNow(Date.now()), FLASH_MS + 50)
    return () => clearTimeout(timer)
  }, [liveChange])

  const statuses = useMemo<Map<string, FileStatus>>(() => {
    if (source.kind === 'proposal') return fileStatuses(headFiles, files)
    if (source.kind === 'live') return liveChange?.statuses ?? new Map()
    return new Map()
  }, [source.kind, headFiles, files, liveChange])

  // A proposal can remove files: keep them in the tree (struck through) so the diff can show them.
  const treeFiles = useMemo(() => {
    if (source.kind !== 'proposal') return files
    const paths = new Set(files.map((file) => file.path))
    return [...files, ...headFiles.filter((file) => !paths.has(file.path))]
  }, [source.kind, files, headFiles])

  const tree = useMemo(() => buildFileTree(treeFiles), [treeFiles])
  const dirty = useMemo(() => changedFolders(statuses), [statuses])
  const firstChanged = source.kind === 'proposal' ? [...statuses.keys()].sort()[0] : undefined
  const fallback = firstChanged ?? defaultFile(tree)
  const currentPath =
    selected && treeFiles.some((file) => file.path === selected) ? selected : fallback
  const current = treeFiles.find((file) => file.path === currentPath) ?? null
  // A source switch can leave stale tabs; show only paths the module still has, and always keep
  // the selected file visible.
  const tabs = [...new Set([...openTabs, ...(currentPath ? [currentPath] : [])])].filter((path) =>
    treeFiles.some((file) => file.path === path),
  )

  useEffect(() => {
    const observer = new MutationObserver(() => {
      // Redefine the theme for the new mode; a theme name must exist before the Editor uses it.
      applyOctoTheme(monaco)
      setDark(document.documentElement.classList.contains('dark'))
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  // Flash the lines the last live change touched in the open file.
  const flashing =
    liveChange && now - liveChange.at < FLASH_MS && currentPath
      ? (liveChange.lines.get(currentPath) ?? [])
      : []
  useEffect(() => {
    const editor = editorRef.current
    if (!editor || flashing.length === 0) return
    const collection = editor.createDecorationsCollection(
      flashing.map((line) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: 'tf-line-changed',
          linesDecorationsClassName: 'tf-line-changed-gutter',
        },
      })),
    )
    editor.revealLineInCenterIfOutsideViewport(flashing[0]!)
    return () => collection.clear()
    // `flashing` is derived from these; listing them keeps the effect from re-running every render.
  }, [currentPath, liveChange, now]) // eslint-disable-line react-hooks/exhaustive-deps

  const diagnostics = query.data?.diagnostics ?? []
  const warnings = diagnostics.filter((item) => item.level === 'warning').length
  const errors = diagnostics.filter((item) => item.level === 'error').length

  function toggle(folder: string) {
    setCollapsed((previousSet) => {
      const next = new Set(previousSet)
      if (next.has(folder)) next.delete(folder)
      else next.add(folder)
      return next
    })
  }

  function selectFile(path: string) {
    setSelected(path)
    setOpenTabs((previousTabs) => (previousTabs.includes(path) ? previousTabs : [...previousTabs, path]))
  }

  function closeTab(path: string) {
    const next = openTabs.filter((item) => item !== path)
    setOpenTabs(next)
    if (path === currentPath) setSelected(next.at(-1) ?? fallback)
  }

  const loading = query.isPending || (source.kind === 'proposal' && headQuery.isPending)
  if (loading) {
    return (
      <p className={`text-ink-3 flex items-center justify-center text-sm ${className}`}>
        Rendering module…
      </p>
    )
  }
  if (query.isError) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </div>
    )
  }

  const status = currentPath ? statuses.get(currentPath) : undefined
  const headContent = headFiles.find((file) => file.path === currentPath)?.content ?? ''
  const proposedContent = files.find((file) => file.path === currentPath)?.content ?? ''
  const theme = dark ? 'octo-dark' : 'octo-light'
  const beforeMount = (instance: typeof monaco) => {
    registerHcl(instance)
    applyOctoTheme(monaco)
  }

  return (
    <div className={`flex min-h-0 flex-col gap-3 ${className}`}>
      {source.kind === 'live' && liveChange && (
        <LiveChangeBar change={liveChange} fresh={now - liveChange.at < FLASH_MS} onOpen={selectFile} />
      )}
      {source.kind === 'proposal' && (
        <p className="text-2xs text-ink-3" data-testid="terraform-proposal-summary">
          {statuses.size === 0
            ? 'This proposal does not change the Terraform.'
            : `${statuses.size} file${statuses.size === 1 ? '' : 's'} change against the live head.`}
        </p>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[230px_minmax(0,1fr)] gap-3">
        <div
          data-testid="terraform-file-tree"
          className="border-border bg-sunken/40 min-h-0 overflow-auto rounded-md border p-1.5"
          role="tree"
          aria-label="Terraform files"
        >
          {tree.map((node) => (
            <TreeNode
              key={node.path}
              node={node}
              depth={0}
              selected={currentPath}
              collapsed={collapsed}
              statuses={statuses}
              dirty={dirty}
              onSelect={selectFile}
              onToggle={toggle}
            />
          ))}
        </div>
        <div className="border-border flex min-h-0 flex-col overflow-hidden rounded-md border">
          <div
            data-testid="terraform-tabs"
            className="bg-surface flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto border-b px-1"
            role="tablist"
            aria-label="Open Terraform files"
          >
            {tabs.map((path) => (
              <div
                key={path}
                className={
                  path === currentPath
                    ? 'bg-canvas text-ink group flex h-7 shrink-0 items-center gap-1 rounded-sm px-2 text-xs font-medium'
                    : 'text-ink-3 hover:text-ink group flex h-7 shrink-0 items-center gap-1 rounded-sm px-2 text-xs'
                }
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={path === currentPath}
                  onClick={() => setSelected(path)}
                  className="max-w-48 truncate"
                  title={path}
                >
                  {path.split('/').at(-1)}
                </button>
                <StatusDot status={statuses.get(path)} />
                {tabs.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close ${path}`}
                    onClick={() => closeTab(path)}
                    className="text-ink-4 hover:text-ink rounded-sm"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            ))}
            {currentPath && (
              <span className="text-2xs text-ink-4 ml-auto shrink-0 truncate px-2 font-mono">
                {currentPath}
              </span>
            )}
          </div>
          <div data-testid="terraform-editor" className="min-h-0 flex-1">
            {source.kind === 'proposal' ? (
              <DiffEditor
                language="hcl"
                original={status === 'added' ? '' : headContent}
                modified={status === 'removed' ? '' : proposedContent}
                originalModelPath={`head/${currentPath ?? ''}`}
                modifiedModelPath={`proposal/${currentPath ?? ''}`}
                theme={theme}
                beforeMount={beforeMount}
                loading={<p className="text-ink-3 p-4 text-sm">Loading editor…</p>}
                options={{ ...EDITOR_OPTIONS, renderSideBySide: true, originalEditable: false }}
              />
            ) : (
              <Editor
                language="hcl"
                path={current?.path}
                value={current?.content ?? ''}
                theme={theme}
                beforeMount={beforeMount}
                onMount={(editor) => {
                  editorRef.current = editor
                }}
                loading={<p className="text-ink-3 p-4 text-sm">Loading editor…</p>}
                options={EDITOR_OPTIONS}
              />
            )}
          </div>
        </div>
      </div>

      {diagnostics.length > 0 && (
        <details className="border-border bg-surface shrink-0 rounded-md border px-3 py-2">
          <summary className="text-2xs text-ink-3 flex cursor-pointer items-center gap-1.5">
            <AlertTriangle className="size-3" aria-hidden />
            {errors} error{errors === 1 ? '' : 's'} · {warnings} warning{warnings === 1 ? '' : 's'}
          </summary>
          <ul className="text-2xs text-ink-3 mt-2 space-y-1">
            {diagnostics.slice(0, 12).map((item) => (
              <li key={`${item.code}-${item.address ?? ''}-${item.message}`}>
                <span className="font-mono">{item.code}</span> {item.message}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function LiveChangeBar({
  change,
  fresh,
  onOpen,
}: {
  change: LiveChange
  fresh: boolean
  onOpen: (path: string) => void
}) {
  const changed = [...change.statuses.entries()].sort(([left], [right]) => left.localeCompare(right))
  return (
    <div
      data-testid="terraform-live-change"
      className={
        fresh
          ? 'border-diff-changed/40 bg-diff-changed-bg text-diff-changed-fg flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 text-xs transition-colors'
          : 'border-border bg-surface text-ink-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 text-xs transition-colors'
      }
    >
      <span className="font-medium">
        Updated to revision {change.revision} · {changed.length} file
        {changed.length === 1 ? '' : 's'} changed
      </span>
      {changed.slice(0, 6).map(([path, status]) => (
        <button
          key={path}
          type="button"
          disabled={status === 'removed'}
          onClick={() => onOpen(path)}
          className="hover:text-ink inline-flex items-center gap-1 font-mono underline-offset-2 hover:underline disabled:line-through disabled:opacity-70"
        >
          <StatusDot status={status} />
          {path}
        </button>
      ))}
      {changed.length > 6 && <span>+{changed.length - 6} more</span>}
    </div>
  )
}

const DOT: Record<FileStatus, string> = {
  added: 'bg-diff-added',
  modified: 'bg-diff-changed',
  removed: 'bg-diff-removed',
}

function StatusDot({ status }: { status: FileStatus | undefined }) {
  if (!status) return null
  return (
    <span
      className={`inline-block size-1.5 shrink-0 rounded-full ${DOT[status]}`}
      role="img"
      aria-label={status}
      data-status={status}
    />
  )
}

export function TerraformPreview({
  architectureId,
  versionId,
  label,
  open,
  onOpenChange,
}: {
  architectureId: string
  versionId: string
  label: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[82vh] max-w-6xl flex-col gap-3 p-4 sm:max-w-6xl"
        data-testid="terraform-preview"
      >
        <DialogHeader className="flex-row flex-wrap items-center gap-2 space-y-0 pr-8">
          <DialogTitle className="text-sm font-medium">Terraform · {label}</DialogTitle>
          <div className="ml-auto flex items-center gap-2">
            <ExportButton
              architectureId={architectureId}
              versionId={versionId}
              label="Download .zip"
              text="Download .zip"
              testId="preview-download"
            />
          </div>
        </DialogHeader>
        <TerraformModuleView
          architectureId={architectureId}
          source={{ kind: 'version', versionId }}
          open={open}
          className="flex-1"
        />
      </DialogContent>
    </Dialog>
  )
}

function TreeNode({
  node,
  depth,
  selected,
  collapsed,
  statuses,
  dirty,
  onSelect,
  onToggle,
}: {
  node: FileNode
  depth: number
  selected: string | null
  collapsed: Set<string>
  statuses: ReadonlyMap<string, FileStatus>
  dirty: ReadonlySet<string>
  onSelect: (path: string) => void
  onToggle: (path: string) => void
}) {
  const indent = { paddingLeft: 6 + depth * 12 }
  if (node.kind === 'folder') {
    const closed = collapsed.has(node.path)
    return (
      <div role="treeitem" aria-expanded={!closed} data-path={node.path}>
        <button
          type="button"
          style={indent}
          onClick={() => onToggle(node.path)}
          className="text-ink-2 hover:bg-muted flex w-full items-center gap-1.5 rounded-sm py-1 pr-1.5 text-left text-xs"
        >
          <ChevronRight className={closed ? 'size-3' : 'size-3 rotate-90'} aria-hidden />
          {closed ? (
            <Folder className="text-ink-4 size-3.5" aria-hidden />
          ) : (
            <FolderOpen className="text-ink-4 size-3.5" aria-hidden />
          )}
          <span className="truncate">{node.name}</span>
          {dirty.has(node.path) && (
            <span className="bg-diff-changed ml-auto inline-block size-1.5 shrink-0 rounded-full" />
          )}
        </button>
        {!closed &&
          node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              collapsed={collapsed}
              statuses={statuses}
              dirty={dirty}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
      </div>
    )
  }
  const status = statuses.get(node.path)
  return (
    <div
      role="treeitem"
      aria-selected={selected === node.path}
      data-path={node.path}
      data-status={status}
    >
      <button
        type="button"
        style={indent}
        onClick={() => onSelect(node.path)}
        className={
          selected === node.path
            ? 'bg-muted text-ink flex w-full items-center gap-1.5 rounded-sm py-1 pr-1.5 text-left text-xs font-medium'
            : 'text-ink-3 hover:bg-muted hover:text-ink flex w-full items-center gap-1.5 rounded-sm py-1 pr-1.5 text-left text-xs'
        }
      >
        <TerraformIcon className="size-3.5" />
        <span className={status === 'removed' ? 'truncate line-through' : 'truncate'}>
          {node.name}
        </span>
        <span className="ml-auto">
          <StatusDot status={status} />
        </span>
      </button>
    </div>
  )
}

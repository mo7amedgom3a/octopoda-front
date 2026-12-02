import Editor from '@monaco-editor/react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ChevronRight, Folder, FolderOpen, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { ErrorState } from '@/components/feedback'
import { applyOctoTheme, monaco } from '@/features/dsl-editor'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

import { terraformModuleQuery } from '../api/preview'
import { buildFileTree, defaultFile, type FileNode } from '../lib/files'
import { registerHcl } from '../monaco/hcl'
import { ExportButton } from './ExportButton'
import { TerraformIcon } from './TerraformIcon'

/**
 * The read-only Terraform module: file tree (folders included), file tabs and Monaco.
 * Reused by the Versions preview dialog and the studio's Terraform tab.
 */
export function TerraformModuleView({
  architectureId,
  versionId,
  open = true,
  className = '',
}: {
  architectureId: string
  versionId: string
  open?: boolean
  className?: string
}) {
  const query = useQuery({ ...terraformModuleQuery(architectureId, versionId), enabled: open })
  const [selected, setSelected] = useState<string | null>(null)
  const [openTabs, setOpenTabs] = useState<string[]>([])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  const files = useMemo(() => query.data?.files ?? [], [query.data])
  const tree = useMemo(() => buildFileTree(files), [files])
  const fallback = defaultFile(tree)
  const currentPath = selected && files.some((file) => file.path === selected) ? selected : fallback
  const current = files.find((file) => file.path === currentPath) ?? null
  // A version switch can leave stale tabs; show only paths the new module still has, and always
  // keep the selected file visible.
  const tabs = [...new Set([...openTabs, ...(currentPath ? [currentPath] : [])])].filter((path) =>
    files.some((file) => file.path === path),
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

  const diagnostics = query.data?.diagnostics ?? []
  const warnings = diagnostics.filter((item) => item.level === 'warning').length
  const errors = diagnostics.filter((item) => item.level === 'error').length

  function toggle(folder: string) {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(folder)) next.delete(folder)
      else next.add(folder)
      return next
    })
  }

  function selectFile(path: string) {
    setSelected(path)
    setOpenTabs((previous) => (previous.includes(path) ? previous : [...previous, path]))
  }

  function closeTab(path: string) {
    const next = openTabs.filter((item) => item !== path)
    setOpenTabs(next)
    if (path === currentPath) setSelected(next.at(-1) ?? fallback)
  }

  if (query.isPending) {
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

  return (
    <div className={`flex min-h-0 flex-col gap-3 ${className}`}>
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
                >
                  {path.split('/').at(-1)}
                </button>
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
          </div>
          <div data-testid="terraform-editor" className="min-h-0 flex-1">
            <Editor
              language="hcl"
              path={current?.path}
              value={current?.content ?? ''}
              theme={dark ? 'octo-dark' : 'octo-light'}
              beforeMount={(instance) => {
                registerHcl(instance)
                applyOctoTheme(monaco)
              }}
              loading={<p className="text-ink-3 p-4 text-sm">Loading editor…</p>}
              options={{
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
              }}
            />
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
          versionId={versionId}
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
  onSelect,
  onToggle,
}: {
  node: FileNode
  depth: number
  selected: string | null
  collapsed: Set<string>
  onSelect: (path: string) => void
  onToggle: (path: string) => void
}) {
  const indent = { paddingLeft: 6 + depth * 12 }
  if (node.kind === 'folder') {
    const closed = collapsed.has(node.path)
    return (
      <div role="treeitem" aria-expanded={!closed}>
        <button
          type="button"
          style={indent}
          onClick={() => onToggle(node.path)}
          className="text-ink-2 hover:bg-muted flex w-full items-center gap-1.5 rounded-sm py-1 text-left text-xs"
        >
          <ChevronRight className={closed ? 'size-3' : 'size-3 rotate-90'} aria-hidden />
          {closed ? (
            <Folder className="text-ink-4 size-3.5" aria-hidden />
          ) : (
            <FolderOpen className="text-ink-4 size-3.5" aria-hidden />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {!closed &&
          node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              collapsed={collapsed}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
      </div>
    )
  }
  return (
    <div role="treeitem" aria-selected={selected === node.path}>
      <button
        type="button"
        style={indent}
        onClick={() => onSelect(node.path)}
        className={
          selected === node.path
            ? 'bg-muted text-ink flex w-full items-center gap-1.5 rounded-sm py-1 text-left text-xs font-medium'
            : 'text-ink-3 hover:bg-muted hover:text-ink flex w-full items-center gap-1.5 rounded-sm py-1 text-left text-xs'
        }
      >
        <TerraformIcon className="size-3.5" />
        <span className="truncate">{node.name}</span>
      </button>
    </div>
  )
}

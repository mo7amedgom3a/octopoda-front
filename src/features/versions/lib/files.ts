/** Rendered module files → a file tree (folders included when paths contain `/`). */

export interface RenderedFile {
  path: string
  content: string
  language: string
}

export interface FileNode {
  name: string
  /** Full module path (`modules/network/main.tf`). */
  path: string
  kind: 'file' | 'folder'
  children: FileNode[]
}

export function buildFileTree(files: readonly { path: string }[]): FileNode[] {
  const root: FileNode = { name: '', path: '', kind: 'folder', children: [] }
  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean)
    let current = root
    parts.forEach((part, index) => {
      const path = parts.slice(0, index + 1).join('/')
      let node = current.children.find((child) => child.name === part)
      if (!node) {
        node = {
          name: part,
          path,
          kind: index === parts.length - 1 ? 'file' : 'folder',
          children: [],
        }
        current.children.push(node)
      }
      current = node
    })
  }
  sortNodes(root.children)
  return root.children
}

function sortNodes(nodes: FileNode[]) {
  nodes.sort((left, right) =>
    left.kind === right.kind
      ? left.name.localeCompare(right.name)
      : left.kind === 'folder'
        ? -1
        : 1,
  )
  for (const node of nodes) sortNodes(node.children)
}

/** Every file in display order (folders first, then names). */
export function flattenFiles(nodes: readonly FileNode[]): FileNode[] {
  const files: FileNode[] = []
  for (const node of nodes) {
    if (node.kind === 'file') files.push(node)
    else files.push(...flattenFiles(node.children))
  }
  return files
}

/** The initial selection: `main.tf`, else `versions.tf`, else the first file. */
export function defaultFile(files: readonly FileNode[]): string | null {
  const flat = flattenFiles(files)
  return (
    flat.find((file) => file.path === 'main.tf')?.path ??
    flat.find((file) => file.path.endsWith('/main.tf'))?.path ??
    flat[0]?.path ??
    null
  )
}

export type FileStatus = 'added' | 'modified' | 'removed'

/** Which paths differ between two module trees (unchanged paths are absent). */
export function fileStatuses(
  before: readonly { path: string; content: string }[],
  after: readonly { path: string; content: string }[],
): Map<string, FileStatus> {
  const old = new Map(before.map((file) => [file.path, file.content]))
  const next = new Map(after.map((file) => [file.path, file.content]))
  const statuses = new Map<string, FileStatus>()
  for (const [path, content] of next) {
    const previous = old.get(path)
    if (previous === undefined) statuses.set(path, 'added')
    else if (previous !== content) statuses.set(path, 'modified')
  }
  for (const path of old.keys()) if (!next.has(path)) statuses.set(path, 'removed')
  return statuses
}

/** The folders that contain a changed file, so a collapsed folder can still show a dot. */
export function changedFolders(statuses: ReadonlyMap<string, FileStatus>): Set<string> {
  const folders = new Set<string>()
  for (const path of statuses.keys()) {
    const parts = path.split('/')
    for (let index = 1; index < parts.length; index += 1) folders.add(parts.slice(0, index).join('/'))
  }
  return folders
}

/** Above this many cells the line diff falls back to "everything between the common ends changed". */
const MAX_DIFF_CELLS = 4_000_000

/**
 * 1-based line numbers of `after` that are new or changed relative to `before` (an LCS diff after
 * trimming the common prefix and suffix, which is where nearly every edit to a module lands).
 */
export function changedLines(before: string, after: string): number[] {
  const a = before.split('\n')
  const b = after.split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1
    endB -= 1
  }
  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  if (midB.length === 0) return []
  if (midA.length === 0 || midA.length * midB.length > MAX_DIFF_CELLS) {
    return midB.map((_, index) => start + index + 1)
  }
  // lcs[i][j] = LCS length of midA[i:] and midB[j:]
  const width = midB.length + 1
  const lcs = new Uint32Array((midA.length + 1) * width)
  const at = (i: number, j: number) => lcs[i * width + j] ?? 0
  for (let i = midA.length - 1; i >= 0; i -= 1) {
    for (let j = midB.length - 1; j >= 0; j -= 1) {
      lcs[i * width + j] =
        midA[i] === midB[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
    }
  }
  const changed: number[] = []
  let i = 0
  let j = 0
  while (j < midB.length) {
    if (i < midA.length && midA[i] === midB[j]) {
      i += 1
      j += 1
    } else if (i < midA.length && at(i + 1, j) >= at(i, j + 1)) {
      i += 1
    } else {
      changed.push(start + j + 1)
      j += 1
    }
  }
  return changed
}

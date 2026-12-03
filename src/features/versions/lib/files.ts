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

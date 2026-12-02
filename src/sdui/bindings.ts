/**
 * Stable path bindings, e.g. `vpc.ui.position` or `lambda.resource.runtime`.
 *
 * The backend guarantees these paths; the renderer only resolves them. Array indices are supported
 * with the usual bracket syntax (`children.childIds[0]`).
 */

export type PathValue = unknown

function segments(path: string): string[] {
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)
}

export function resolvePath(root: unknown, path: string): PathValue {
  return segments(path).reduce<PathValue>((value, key) => {
    if (value === null || value === undefined) return undefined
    if (Array.isArray(value)) {
      const index = Number(key)
      return Number.isInteger(index) ? value[index] : undefined
    }
    if (typeof value !== 'object') return undefined
    return (value as Record<string, unknown>)[key]
  }, root)
}

export function hasPath(root: unknown, path: string): boolean {
  return resolvePath(root, path) !== undefined
}

export function selectPaths(root: unknown, paths: readonly string[]): Record<string, PathValue> {
  return Object.fromEntries(paths.map((path) => [path, resolvePath(root, path)]))
}

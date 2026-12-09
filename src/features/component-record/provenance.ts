import type { ProvenanceSource } from '@/components/status'

import type { ProvenanceEntry } from './api/schema'

/** Backend source names → the design system's provenance groups. */
export function provenanceSource(source: string): ProvenanceSource | string {
  if (source === 'terraform-import' || source === 'import' || source === 'git') return 'import'
  if (source === 'octo' || source === 'dsl') return 'dsl'
  return source
}

/** "Imported from plan.json", "Edited on canvas"… (the effect, in plain words). */
export function describeProvenance(e: ProvenanceEntry): string {
  const file = e.ref?.match(/[\w.-]+\.(json|tf|octo)\b/)?.[0]
  switch (provenanceSource(e.source)) {
    case 'import':
      return file ? `Imported from ${file}` : 'Imported from Terraform'
    case 'canvas':
      return 'Edited on canvas'
    case 'dsl':
      return file ? `Edited in ${file}` : 'Edited in .octo'
    case 'agent':
      return 'Proposed by the agent'
    case 'mcp':
      return 'Changed through MCP'
    case 'restore':
      return 'Restored from a version'
    case 'fix':
      return 'Applied a finding fix'
    case 'cost':
      return 'Applied a cost scenario'
    default:
      return `Changed by ${e.source}`
  }
}

/** `/overrides/memory_size` → `memory_size`, `/` → `created`. */
export function pathLabel(path: string) {
  if (path === '/' || path === '') return 'created'
  return path
    .replace(/^\/overrides\//, '')
    .replace(/^\//, '')
    .replaceAll('~1', '/')
    .replaceAll('~0', '~')
}

const newestFirst = (a: ProvenanceEntry, b: ProvenanceEntry) =>
  (b.revision ?? 0) - (a.revision ?? 0) || b.recordedAt.localeCompare(a.recordedAt)

/** History of one config key, newest first; falls back to the component's creation. */
export function fieldHistory(entries: ProvenanceEntry[], key: string): ProvenanceEntry[] {
  const own = entries.filter(
    (e) => e.path === `/overrides/${key}` || e.path.startsWith(`/overrides/${key}/`),
  )
  return (own.length > 0 ? own : entries.filter((e) => e.path === '/')).sort(newestFirst)
}

/** All entries grouped by change set (one row per edit), newest first. */
export function editsOf(entries: ProvenanceEntry[]) {
  const groups = new Map<string, { entry: ProvenanceEntry; paths: string[] }>()
  for (const e of [...entries].sort(newestFirst)) {
    const key = e.changeSetId ?? `${e.revision}:${e.recordedAt}`
    const g = groups.get(key)
    if (g) g.paths.push(pathLabel(e.path))
    else groups.set(key, { entry: e, paths: [pathLabel(e.path)] })
  }
  return [...groups.values()]
}

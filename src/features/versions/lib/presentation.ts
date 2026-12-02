import type { Version, VersionDiff } from '../types'

/** Where a version came from: the recorder's message, then the actor's client/type. */
export function versionSource(version: Version): string {
  return version.message || version.createdBy.client || version.createdBy.type
}

export function versionAuthor(version: Version): string {
  return version.createdBy.name || version.createdBy.id
}

export function versionDiffCount(diff: VersionDiff | null | undefined): number {
  if (!diff) return 0
  const section = (part: { added: string[]; changed: string[]; removed: string[] }) =>
    part.added.length + part.changed.length + part.removed.length
  return section(diff.components) + section(diff.connections)
}

export function shortHash(hash: string): string {
  return hash.slice(0, 10)
}

export function versionOptions(versions: Version[]) {
  return versions.map((version) => ({
    value: version.id,
    label: `${version.label} · ${versionSource(version)}`,
    seq: version.seq,
  }))
}

/**
 * Placement and connection rules from the catalog (`GET /v1/catalog/kinds/{kind}`): instant
 * feedback while dragging. The server stays the authority; these only predict its answer.
 */
import type { KindOut } from '@/shared/api/sdk'

export type Catalog = ReadonlyMap<string, KindOut>

export interface Verdict {
  ok: boolean
  /** Why not, in plain words. */
  reason?: string
}

const label = (catalog: Catalog, kind: string | null | undefined) =>
  (kind && catalog.get(kind)?.displayName) || kind || 'the canvas'

/** Can a `kind` live inside `parentKind` (null = top level)? */
export function canPlace(catalog: Catalog, kind: string, parentKind: string | null): Verdict {
  const k = catalog.get(kind)
  if (!k) return { ok: true }
  if (parentKind === null) {
    const required = k.parents.find((p) => p.required)
    return required
      ? { ok: false, reason: `${k.displayName} must go inside a ${label(catalog, required.kind)}` }
      : { ok: true }
  }
  if (k.allowedParents.includes(parentKind)) return { ok: true }
  if (k.allowedParents.length === 0) {
    return {
      ok: false,
      reason: `${k.displayName} goes on the canvas, not inside a ${label(catalog, parentKind)}`,
    }
  }
  const allowed = k.allowedParents.map((p) => label(catalog, p)).join(' or ')
  return { ok: false, reason: `${k.displayName} can only go inside a ${allowed}` }
}

/** Intents allowed from `fromKind` to `toKind` (outbound of the source, inbound of the target). */
export function intentsBetween(catalog: Catalog, fromKind: string, toKind: string): string[] {
  const out = new Set<string>()
  for (const c of catalog.get(fromKind)?.connections ?? []) {
    if (c.direction === 'outbound' && c.kind === toKind) c.intents.forEach((i) => out.add(i))
  }
  for (const c of catalog.get(toKind)?.connections ?? []) {
    if (c.direction === 'inbound' && c.kind === fromKind) c.intents.forEach((i) => out.add(i))
  }
  return [...out]
}

/** Kinds `fromKind` can connect to. */
export function connectableKinds(catalog: Catalog, fromKind: string): string[] {
  const out = new Set<string>()
  for (const c of catalog.get(fromKind)?.connections ?? [])
    if (c.direction === 'outbound') out.add(c.kind)
  for (const [kind, k] of catalog) {
    if (k.connections.some((c) => c.direction === 'inbound' && c.kind === fromKind)) out.add(kind)
  }
  return [...out]
}

export function canConnect(
  catalog: Catalog,
  fromKind: string,
  toKind: string,
): Verdict & { intents: string[] } {
  if (!catalog.has(fromKind) || !catalog.has(toKind)) return { ok: true, intents: [] }
  const intents = intentsBetween(catalog, fromKind, toKind)
  if (intents.length > 0) return { ok: true, intents }
  const targets = connectableKinds(catalog, fromKind).map((k) => label(catalog, k))
  return {
    ok: false,
    intents,
    reason:
      targets.length > 0
        ? `${label(catalog, fromKind)} can't connect to ${label(catalog, toKind)}. It connects to ${targets.join(', ')}.`
        : `${label(catalog, fromKind)} doesn't connect to other components.`,
  }
}

/** Human words for an intent: `reads_writes` → "reads & writes". */
export function intentLabel(intent: string) {
  return intent.replace('reads_writes', 'reads & writes').replaceAll('_', ' ')
}

export type IntentFamily = 'data' | 'event' | 'route' | 'security'

export function intentFamily(intent: string): IntentFamily {
  if (['triggers', 'publishes_to', 'subscribes_to'].includes(intent)) return 'event'
  if (['secured_by', 'uses_identity'].includes(intent)) return 'security'
  if (['routes_to', 'invokes', 'egress_to'].includes(intent)) return 'route'
  return 'data'
}

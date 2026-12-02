/**
 * What the cursor is in, for completions and hovers. Pure (no Monaco) so it can be tested.
 *
 * Grammar (see octopoda-backend examples/orders-infra/orders.octo):
 *   architecture <name>
 *   <indent><kind> <handle> [of <owner>] key=value flag …     (2-space indent = nesting)
 *   <from> -> <to> : <intent> [action, …]
 *   # comment
 */
import type { OctoKind, OctoLanguage } from '../api/language'

export type CursorContext =
  | { type: 'line-start'; prefix: string }
  | { type: 'after-handle'; from: string }
  | { type: 'edge-target'; from: string; prefix: string }
  | { type: 'edge-intent'; from: string; to: string; prefix: string }
  | { type: 'owner'; prefix: string }
  | { type: 'attribute'; kind: OctoKind; used: string[]; prefix: string }
  | { type: 'value'; kind: OctoKind; key: string; prefix: string }
  | { type: 'none' }

export function kindIndex(lang: OctoLanguage) {
  const byToken = new Map<string, OctoKind>()
  for (const k of lang.kinds) {
    byToken.set(k.token, k)
    k.aliases.forEach((a) => byToken.set(a, k))
    byToken.set(k.typeKey, k)
  }
  return byToken
}

const COMPONENT_LINE = /^\s*([a-z][\w-]*)\s+([a-z0-9][\w.-]*)/

/** handle → kind for every component declared in the document. */
export function handlesIn(text: string, kinds: Map<string, OctoKind>): Map<string, OctoKind> {
  const out = new Map<string, OctoKind>()
  for (const line of text.split('\n')) {
    const m = COMPONENT_LINE.exec(line)
    const kind = m && kinds.get(m[1]!)
    if (kind) out.set(m[2]!, kind)
  }
  return out
}

/** Split on spaces, keeping quoted strings and [lists] whole. */
function words(s: string): string[] {
  // A word is non-space characters, where a quoted string or a [list] counts as part of the word
  // (`description="a b"` is one word).
  return s.match(/(?:"(?:[^"\\]|\\.)*"?|\[[^\]]*\]?|[^\s"[])+/g) ?? []
}

export function cursorContext(
  lineBeforeCursor: string,
  kinds: Map<string, OctoKind>,
): CursorContext {
  if (/^\s*#/.test(lineBeforeCursor)) return { type: 'none' }
  const ws = words(lineBeforeCursor)
  const endsWithSpace = /\s$/.test(lineBeforeCursor)
  const current = endsWithSpace ? '' : (ws.at(-1) ?? '')
  const done = endsWithSpace ? ws : ws.slice(0, -1)

  if (done.length === 0) return { type: 'line-start', prefix: current }

  // Connections: from -> to : intent
  if (done[1] === '->' || (done.length === 1 && current === '->')) {
    if (done.length === 1) return { type: 'none' }
    if (done.length === 2) return { type: 'edge-target', from: done[0]!, prefix: current }
    if (done.length === 3 && current !== ':') return { type: 'none' }
    if (done.length === 4 && done[3] === ':')
      return { type: 'edge-intent', from: done[0]!, to: done[2]!, prefix: current }
    if (done.length === 3 && current === ':') return { type: 'none' }
    return { type: 'none' }
  }

  const kind = kinds.get(done[0]!)
  if (!kind) return done.length === 1 ? { type: 'after-handle', from: done[0]! } : { type: 'none' }
  if (done.length === 1) return { type: 'none' } // typing the handle
  if (done.at(-1) === 'of') return { type: 'owner', prefix: current }
  const eq = current.indexOf('=')
  if (eq >= 0)
    return { type: 'value', kind, key: current.slice(0, eq), prefix: current.slice(eq + 1) }
  const used = done.slice(2).map((w) => w.split('=')[0]!)
  return { type: 'attribute', kind, used, prefix: current }
}

/** Intents allowed from one kind to another (the source kind's connection rules). */
export function intentsFor(from: OctoKind | undefined, to: OctoKind | undefined): string[] {
  if (!from || !to) return []
  return from.connections
    .filter((c) => c.target === to.token || to.aliases.includes(c.target))
    .flatMap((c) => c.intents)
}

/** First line that differs between two texts (1-based), for the change set's `ref`. */
export function firstChangedLine(before: string, after: string): number {
  const a = before.split('\n')
  const b = after.split('\n')
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i + 1
}

/**
 * Canvas pages: named windows on the one architecture graph. The built-in ones exist for every
 * architecture; custom ones are made by people. A page decides what is drawn and keeps its own
 * layout; editing a component on any page edits the architecture.
 */
import type { PageKind, ViewOut } from '@/shared/api/sdk'

export const MAIN_PAGE = 'default'

/** A page that draws only part of the graph: what is missing from the view may be filtered out. */
export const isFiltered = (view: Pick<ViewOut, 'page'>) => (view.page?.kind ?? 'main') !== 'main'

/** A flat page (IAM, dependencies, request flow): no containers, so a drag only moves the card. */
export const isTree = (view: Pick<ViewOut, 'page'>) => Boolean(view.page?.tree)

/** What an empty page says, per kind. */
export const EMPTY_PAGE: Record<
  Exclude<PageKind, 'main'>,
  { title: string; description: string }
> = {
  network: {
    title: 'No network yet',
    description: 'VPCs, subnets, gateways and what runs inside them show up here.',
  },
  iam: {
    title: 'No IAM yet',
    description: 'Roles, policies and who uses them show up here.',
  },
  dependencies: {
    title: 'No services yet',
    description: 'Services and what they depend on show up here.',
  },
  request_flow: {
    title: 'No request flow yet',
    description: 'Connect services (routes to, invokes, triggers) to see each hop in order.',
  },
  custom: {
    title: 'This page is empty',
    description: 'Add components that are already in the architecture, or drag in new ones.',
  },
}

type Parented = Record<string, { parentId?: string | null }>

/** Every component inside `ids` in the architecture, drawn on this page or not. */
export function insideOf(components: Parented, ids: Iterable<string>): Set<string> {
  const children = new Map<string, string[]>()
  for (const [id, c] of Object.entries(components)) {
    if (c.parentId) children.set(c.parentId, [...(children.get(c.parentId) ?? []), id])
  }
  const roots = new Set(ids)
  const out = new Set<string>()
  const queue = [...roots]
  while (queue.length > 0) {
    for (const child of children.get(queue.pop()!) ?? []) {
      if (out.has(child) || roots.has(child)) continue
      out.add(child)
      queue.push(child)
    }
  }
  return out
}

/** A custom page's list after adding components: a container brings what is inside it. */
export function withComponents(
  listed: readonly string[],
  components: Parented,
  ids: readonly string[],
): string[] {
  return [...new Set([...listed, ...ids, ...insideOf(components, ids)])]
}

/** …and after removing some: what is inside a removed container leaves with it. */
export function withoutComponents(
  listed: readonly string[],
  components: Parented,
  ids: readonly string[],
): string[] {
  const gone = new Set([...ids, ...insideOf(components, ids)])
  return listed.filter((id) => !gone.has(id))
}

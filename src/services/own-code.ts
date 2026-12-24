/**
 * Components defined in the person's own Terraform (backlog A8). Octopoda only ever writes its
 * managed folder, so editing one of these here changes the platform but not that code: the person
 * confirms once per component, then makes the same change in git.
 */
import { create } from 'zustand'

import type { ComponentOut } from '@/shared/api/sdk'
import { selectDisplayGraph, type PublicOp, type UiAction, useGraphStore } from '@/stores/graph'

export interface OwnCodeComponent {
  id: string
  name: string
  address: string
  root: string
}

interface OwnCodeState {
  /** The folder Octopoda writes in the bound repository; `null` when none is bound. */
  managedRoot: string | null
  confirmed: ReadonlySet<string>
  request: { components: OwnCodeComponent[]; answer: (ok: boolean) => void } | null
  setManagedRoot: (root: string | null) => void
}

const folder = (path: unknown) =>
  typeof path === 'string' ? path.trim().replace(/^\/+|\/+$/g, '') : ''

export const useOwnCode = create<OwnCodeState>()((set) => ({
  managedRoot: null,
  confirmed: new Set(),
  request: null,
  setManagedRoot: (root) => set({ managedRoot: root === null ? null : folder(root) }),
}))

/** Where the person's own Terraform defines this component, or `null` when Octopoda manages it. */
export function ownCodeOf(
  component: Pick<ComponentOut, 'id' | 'name' | 'sourceRefs'> | undefined,
  managedRoot: string | null,
): OwnCodeComponent | null {
  if (!component || managedRoot === null) return null
  for (const ref of component.sourceRefs ?? []) {
    const { type, address, root } = ref as { type?: string; address?: string; root?: string }
    if (type === 'terraform' && address && folder(root) !== managedRoot) {
      return { id: component.id, name: component.name, address, root: folder(root) || '.' }
    }
  }
  return null
}

/** The existing components an edit changes (moving a box on the canvas is not an edit). */
export function editedByActions(
  actions: UiAction[],
  components: Record<string, Pick<ComponentOut, 'id' | 'parentId'>> = selectDisplayGraph(
    useGraphStore.getState(),
  )?.components ?? {},
): string[] {
  const within = (id: string): string[] => [
    id,
    ...Object.values(components)
      .filter((c) => c.parentId === id)
      .flatMap((c) => within(c.id)),
  ]
  return actions.flatMap((a) => {
    if (a.type === 'remove' && a.withChildren) return within(a.componentId)
    return a.type === 'update' || a.type === 'move' || a.type === 'remove' ? [a.componentId] : []
  })
}

export function editedByOps(ops: PublicOp[]): string[] {
  return ops.flatMap((op) =>
    op.op.startsWith('component.') && typeof op.targetId === 'string' ? [op.targetId] : [],
  )
}

/** Resolves `true` when nothing needs confirming, or once the person confirms. */
export function confirmOwnCode(componentIds: string[]): Promise<boolean> {
  const { managedRoot, confirmed, request } = useOwnCode.getState()
  const components = selectDisplayGraph(useGraphStore.getState())?.components ?? {}
  const asking = [...new Set(componentIds)]
    .filter((id) => !confirmed.has(id))
    .map((id) => ownCodeOf(components[id], managedRoot))
    .filter((found): found is OwnCodeComponent => found !== null)
  if (asking.length === 0) return Promise.resolve(true)
  request?.answer(false) // one question at a time: the newer edit replaces the older one
  return new Promise((resolve) => {
    useOwnCode.setState({
      request: {
        components: asking,
        answer: (ok) => {
          useOwnCode.setState((s) => ({
            request: null,
            confirmed: ok ? new Set([...s.confirmed, ...asking.map((c) => c.id)]) : s.confirmed,
          }))
          resolve(ok)
        },
      },
    })
  })
}

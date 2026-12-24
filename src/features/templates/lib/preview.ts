/**
 * Read a template's ops (the Terraform importer's `component.add` / `edge.add`, with temp ids)
 * into what the detail page shows: a component tree and the connections between handles.
 */

export interface PreviewComponent {
  tempId: string
  handle: string
  name: string
  kind: string
  children: PreviewComponent[]
}

export interface PreviewEdge {
  from: string
  to: string
  intent: string | null
}

export interface Preview {
  roots: PreviewComponent[]
  edges: PreviewEdge[]
  count: number
}

type Op = Record<string, unknown>

const text = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : typeof value === 'number' ? String(value) : null

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

export function buildPreview(ops: Op[]): Preview {
  const byId = new Map<string, PreviewComponent>()
  const parentOf = new Map<string, string>()
  const order: string[] = []
  for (const op of ops) {
    const component = op.op === 'component.add' ? record(op.component) : null
    const tempId = text(component?.tempId)
    if (!component || !tempId) continue
    const handle = text(component.handle) ?? tempId
    byId.set(tempId, {
      tempId,
      handle,
      name: text(component.name) ?? handle,
      kind: text(component.kind) ?? 'generic',
      children: [],
    })
    const parent = text(component.parentId)
    if (parent) parentOf.set(tempId, parent)
    order.push(tempId)
  }

  const roots: PreviewComponent[] = []
  for (const tempId of order) {
    const node = byId.get(tempId)!
    const parent = byId.get(parentOf.get(tempId) ?? '')
    // A parent the ops don't define (or a cycle back to itself) leaves the node at the top.
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }

  const edges: PreviewEdge[] = []
  for (const op of ops) {
    const edge = op.op === 'edge.add' ? record(op.edge) : null
    const from = byId.get(text(edge?.fromId) ?? '')
    const to = byId.get(text(edge?.toId) ?? '')
    if (from && to) edges.push({ from: from.handle, to: to.handle, intent: text(edge?.intent) })
  }
  return { roots, edges, count: byId.size }
}

/** `{handle: cents}` sorted by cost, from `evidence.estimate.byComponent`. */
export function costLines(evidence: Record<string, unknown>): { handle: string; cents: number }[] {
  const byComponent = record(record(evidence.estimate)?.byComponent) ?? {}
  return Object.entries(byComponent)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0)
    .map(([handle, cents]) => ({ handle, cents }))
    .sort((a, b) => b.cents - a.cents)
}

export interface TopFinding {
  ruleId: string
  severity: string
  title: string
  tool: string | null
  component: string | null
}

/** The scan's top findings, recorded at build time (`evidence.findings.top`). */
export function topFindings(evidence: Record<string, unknown>): TopFinding[] {
  const top = record(evidence.findings)?.top
  if (!Array.isArray(top)) return []
  return top.flatMap((item) => {
    const row = record(item)
    const ruleId = text(row?.ruleId)
    if (!row || !ruleId) return []
    return [
      {
        ruleId,
        severity: text(row.severity) ?? 'info',
        title: text(row.title) ?? ruleId,
        tool: text(row.tool),
        component: text(row.component),
      },
    ]
  })
}

/** Terraform resources the import left out (`evidence.unmapped`): shown so nobody is surprised. */
export function unmapped(evidence: Record<string, unknown>): string[] {
  const rows = evidence.unmapped
  if (!Array.isArray(rows)) return []
  return rows.flatMap((item) => {
    const row = record(item)
    const label = text(row?.address) ?? text(row?.type) ?? text(item)
    return label ? [label] : []
  })
}

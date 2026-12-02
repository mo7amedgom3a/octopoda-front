/** Change sets this tab submitted, so realtime echoes of our own edits stay quiet. */
const own = new Set<string>()
const LIMIT = 200

export function rememberOwnChangeSet(id: string | null | undefined) {
  if (!id) return
  own.add(id)
  if (own.size > LIMIT) own.delete(own.values().next().value!)
}

export function isOwnChangeSet(id: unknown): boolean {
  return typeof id === 'string' && own.has(id)
}

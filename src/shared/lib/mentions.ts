/**
 * What a person points at in a message to the agent: a component, something drawn on the page, an
 * icon or a page. The text carries `@token`; the ids travel next to it (`context.mentions`) and the
 * server looks them up again, so a name here is only for people.
 */
export type MentionType = 'component' | 'item' | 'icon' | 'page'

export interface Mention {
  type: MentionType
  id: string
  name: string
  /** The kind of a component or a drawn item, for the second line of a choice. */
  kind?: string | null
  iconUrl?: string | null
}

/** A mention that is in the text as `@token`. */
export interface PickedMention extends Mention {
  token: string
}

/** The server takes this many per message. */
export const MAX_MENTIONS = 20
const WORD = 'A-Za-z0-9_./-'
const MAX_TOKEN = 40

export const sameMention = (a: Mention, b: Mention) => a.type === b.type && a.id === b.id

/** `Check with finance` → `check-with-finance`; never the token of another mention. */
export function tokenFor(mention: Mention, taken: readonly PickedMention[]): string {
  const known = taken.find((other) => sameMention(other, mention))
  if (known) return known.token
  const base =
    mention.name
      .trim()
      .toLowerCase()
      .replace(new RegExp(`[^${WORD.replace('A-Z', '')}]+`, 'g'), '-')
      .slice(0, MAX_TOKEN)
      .replace(/^[-./]+|[-./]+$/g, '') || mention.type
  let token = base
  for (let n = 2; taken.some((other) => other.token === token); n++) token = `${base}-${n}`
  return token
}

/** The `@word` being typed at the caret, or null. An `@` inside a word (an email) is not one. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const found = new RegExp(`(?:^|[\\s(,])@([${WORD}]{0,${MAX_TOKEN}})$`).exec(text.slice(0, caret))
  return found ? { start: caret - found[1]!.length - 1, query: found[1]! } : null
}

/** Put `@token ` over `[start, end)`; the caret goes after it. */
export function insertMention(text: string, start: number, end: number, token: string) {
  const before = text.slice(0, start)
  const gap = before && !/[\s(,]$/.test(before) ? ' ' : ''
  const after = text.slice(end).replace(/^ /, '')
  const head = `${before}${gap}@${token} `
  return { text: head + after, caret: head.length }
}

/** The picked mentions whose `@token` is still in the text. */
export function mentionsIn(text: string, picked: readonly PickedMention[]): PickedMention[] {
  const tokens = new Set(
    [...text.matchAll(new RegExp(`(?:^|[\\s(,])@([${WORD}]+)`, 'g'))].flatMap(([, word]) => [
      word!,
      word!.replace(/[-./]+$/, ''), // "…next to @orders-db."
    ]),
  )
  return picked.filter((mention) => tokens.has(mention.token))
}

/** What the message sends: ids only, without repeats. */
export function mentionContext(mentions: readonly Mention[]) {
  const unique = mentions.filter((m, i) => mentions.findIndex((o) => sameMention(o, m)) === i)
  return unique.slice(0, MAX_MENTIONS).map(({ type, id }) => ({ type, id }))
}

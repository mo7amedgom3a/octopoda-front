import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useDeferredValue, useMemo } from 'react'

import { EMPTY } from '@/canvas/drawing/document'
import { drawingKey, useDrawing } from '@/canvas/drawing/store'
import { iconsQuery, pagesQuery } from '@/features/architecture-canvas'
import type { Mention } from '@/shared/lib/mentions'
import { useGraphStore } from '@/stores/graph'

import { componentMention, itemMention } from '@/canvas/mentions'

export interface MentionGroup {
  title: string
  options: Mention[]
}

const PER_GROUP = 6
/** One letter matches hundreds of icons, and none of them is meant yet. */
const ICON_QUERY = 2

const matches = (needle: string, ...values: (string | null | undefined)[]) =>
  values.some((value) => value?.toLowerCase().includes(needle))

/** What `@query` can mean here. `null`: nothing is being mentioned. */
export function useMentionOptions(arcId: string, page: string | null, query: string | null) {
  const open = query !== null
  const typed = useDeferredValue((query ?? '').toLowerCase())
  // Tokens use dashes where names have spaces.
  const words = typed.replaceAll('-', ' ')
  const components = useGraphStore((s) => s.committed?.components)
  const doc = useDrawing((s) => (page && s.pages[drawingKey(arcId, page)]?.doc) || EMPTY)
  const drawnIcons = useDrawing((s) => s.icons)
  const pages = useQuery({ ...pagesQuery(arcId), enabled: open })
  const icons = useInfiniteQuery({
    ...iconsQuery(words, null),
    enabled: open && typed.length >= ICON_QUERY,
  })

  return useMemo<MentionGroup[]>(() => {
    if (!open) return []
    const found = Object.values(components ?? {})
      .filter((c) => matches(typed, c.handle, c.name, c.kind))
      // What people name comes before the helpers Octopoda made for it, and prefixes before the rest.
      .sort(
        (a, b) =>
          Number(Boolean(a.ownedById)) - Number(Boolean(b.ownedById)) ||
          Number(b.handle.startsWith(typed)) - Number(a.handle.startsWith(typed)) ||
          a.handle.localeCompare(b.handle),
      )
      .map(componentMention)
    const drawn = [...doc.items, ...doc.connectors]
      .map((element) => itemMention(element, drawnIcons))
      .filter((mention) => matches(words, mention.name, mention.kind))
    const library =
      typed.length >= ICON_QUERY && !icons.isPlaceholderData
        ? (icons.data?.pages[0]?.data ?? []).map<Mention>((icon) => ({
            type: 'icon',
            id: icon.key,
            name: icon.name,
            kind: icon.pack ?? icon.provider,
            iconUrl: icon.url,
          }))
        : []
    const elsewhere = (pages.data ?? [])
      .filter((p) => matches(words, p.title))
      .map<Mention>((p) => ({ type: 'page', id: p.id, name: p.title, kind: 'Page' }))
    return [
      { title: 'Components', options: found },
      { title: 'On this page', options: drawn },
      { title: 'Icons', options: library },
      { title: 'Pages', options: elsewhere },
    ]
      .map((group) => ({ ...group, options: group.options.slice(0, PER_GROUP) }))
      .filter((group) => group.options.length > 0)
  }, [open, typed, words, components, doc, drawnIcons, icons, pages.data])
}

import type { DrawingConnector, DrawingItem } from '@/canvas/drawing/document'
import { EMPTY } from '@/canvas/drawing/document'
import { drawingKey, useDrawing } from '@/canvas/drawing/store'
import type { ComponentOut } from '@/shared/api/sdk'
import type { Mention } from '@/shared/lib/mentions'
import { useGraphStore } from '@/stores/graph'

export const componentMention = (
  component: Pick<ComponentOut, 'id' | 'handle' | 'kind'>,
): Mention => ({
  type: 'component',
  id: component.id,
  name: component.handle,
  kind: component.kind,
})

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const iconName = (key: string) => key.split('/').at(-1)!.replaceAll(/[-_]/g, ' ')

export function itemMention(
  element: DrawingItem | DrawingConnector,
  icons: Record<string, string | null> = {},
): Mention {
  if (!('type' in element)) {
    return { type: 'item', id: element.id, name: element.label?.trim() || 'Line', kind: 'line' }
  }
  const text = element.text?.trim().split('\n')[0]?.slice(0, 60)
  const kind = element.shape ?? element.type
  return {
    type: 'item',
    id: element.id,
    name: text || capital(element.icon ? iconName(element.icon) : kind),
    kind,
    iconUrl: element.icon ? icons[element.icon] : null,
  }
}

/** Something on the open page by its canvas id, or null (a zone, a component not saved yet). */
export function mentionOf(arcId: string, page: string, id: string): Mention | null {
  const component = useGraphStore.getState().committed?.components[id]
  if (component) return componentMention(component)
  const { pages, icons } = useDrawing.getState()
  const doc = pages[drawingKey(arcId, page)]?.doc ?? EMPTY
  const element = [...doc.items, ...doc.connectors].find((e) => e.id === id)
  return element ? itemMention(element, icons) : null
}

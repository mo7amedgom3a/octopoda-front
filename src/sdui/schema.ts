import { z } from 'zod'

/**
 * Runtime contract for `GET /v1/architectures/{a}/view`.
 *
 * Geometry is backend-owned: `position` is relative to the parent's content origin and
 * `absolutePosition` is already composed. The renderer must not run its own packer.
 */

export const pointSchema = z.object({ x: z.number(), y: z.number() })
export const sizeSchema = z.object({ width: z.number(), height: z.number() })
export const paddingSchema = z.object({
  top: z.number(),
  right: z.number(),
  bottom: z.number(),
  left: z.number(),
})
export const edgesSchema = z.object({
  left: z.boolean(),
  right: z.boolean(),
  top: z.boolean(),
  bottom: z.boolean(),
})
export const colorSchema = z
  .object({
    background: z.string().nullable().optional(),
    border: z.string().nullable().optional(),
    text: z.string().nullable().optional(),
  })
  .nullable()

export const uiLayoutSchema = z.object({
  autoMargin: z.boolean(),
  autoPadding: z.boolean(),
  margin: z.number(),
  padding: paddingSchema,
  source: z.enum(['auto', 'stored', 'catalog']),
})

export const uiSchema = z.object({
  edges: edgesSchema,
  position: pointSchema,
  absolutePosition: pointSchema.nullable().optional(),
  size: sizeSchema,
  color: colorSchema,
  layout: uiLayoutSchema,
  collapsed: z.boolean(),
  pinned: z.boolean(),
})

export const dynamicComponentSchema = z.object({
  id: z.string(),
  type: z.string(),
  ui: uiSchema,
  resource: z.record(z.string(), z.unknown()),
  parent: z.object({ parentId: z.string() }).nullable().optional(),
  children: z
    .object({ childIds: z.array(z.string()) })
    .nullable()
    .optional(),
  version: z.string(),
  handle: z.string(),
  name: z.string(),
  kind: z.string(),
  iconUrl: z.string().nullable().optional(),
  isContainer: z.boolean().optional(),
  lifecycle: z.string(),
})

export const connectionSchema = z.object({
  id: z.string(),
  fromId: z.string(),
  toId: z.string(),
  intent: z.string(),
  label: z.string(),
})

export const viewSchema = z.object({
  schemaVersion: z.string(),
  architectureId: z.string(),
  viewId: z.string(),
  revision: z.number(),
  layoutMode: z.enum(['auto', 'stored']),
  layoutRevision: z.number(),
  layoutHash: z.string().nullable().optional(),
  bounds: z.record(z.string(), z.number()),
  components: z.array(dynamicComponentSchema),
  connections: z.array(connectionSchema),
  viewport: z.record(z.string(), z.unknown()),
  diagnostics: z.array(
    z.object({
      code: z.string(),
      level: z.string(),
      message: z.string(),
      componentId: z.string().nullable().optional(),
    }),
  ),
})

export type DynamicComponent = z.infer<typeof dynamicComponentSchema>
export type ViewDocument = z.infer<typeof viewSchema>
export type UiLayout = z.infer<typeof uiLayoutSchema>

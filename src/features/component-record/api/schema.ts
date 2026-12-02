import { z } from 'zod'

/**
 * Runtime contract for `GET /v1/architectures/{a}/components/{c}/ui` (the OpenAPI types it as a
 * plain object, so we validate it here).
 */
const ref = z.object({ id: z.string(), handle: z.string(), kind: z.string() })

export const provenanceSchema = z.object({
  path: z.string(),
  authority: z.string(),
  source: z.string(),
  ref: z.string().nullable().optional(),
  changeSetId: z.string().nullable().optional(),
  revision: z.number().nullable().optional(),
  actor: z
    .object({ type: z.string(), id: z.string(), name: z.string().nullable().optional() })
    .nullable()
    .optional(),
  recordedAt: z.string(),
})

const connection = z.object({
  id: z.string(),
  peerId: z.string(),
  peerHandle: z.string(),
  peerKind: z.string(),
  intent: z.string(),
  actions: z.array(z.string()).default([]),
  protocol: z.string().nullable().optional(),
  port: z.number().nullable().optional(),
})

export const componentRecordSchema = z.object({
  revision: z.number(),
  component: z.object({
    id: z.string(),
    handle: z.string(),
    name: z.string(),
    kind: z.string(),
    displayName: z.string(),
    iconUrl: z.string().nullable().optional(),
    lifecycle: z.string(),
    parent: ref.nullable().optional(),
    owner: ref.nullable().optional(),
  }),
  children: z.array(ref).default([]),
  companions: z.array(ref).default([]),
  config: z.object({
    effective: z.record(z.string(), z.unknown()),
    overrides: z.record(z.string(), z.unknown()),
    defaults: z.record(z.string(), z.unknown()),
    injected: z.record(z.string(), z.unknown()).default({}),
  }),
  form: z.object({
    typeKey: z.string(),
    jsonSchema: z.record(z.string(), z.unknown()),
    fields: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
    fieldOrder: z.array(z.string()).default([]),
  }),
  provenance: z.array(provenanceSchema).default([]),
  connections: z.object({
    outbound: z.array(connection).default([]),
    inbound: z.array(connection).default([]),
  }),
  badges: z.object({
    findings: z.record(z.string(), z.number()).default({}),
    monthlyCostCents: z.number().nullable().optional(),
    versionId: z.string().nullable().optional(),
  }),
  actions: z.object({
    canEdit: z.boolean(),
    removable: z.boolean(),
    allowedChildKinds: z.array(z.string()).default([]),
    connectTargets: z
      .array(z.object({ kind: z.string(), intents: z.array(z.string()) }))
      .default([]),
    companionKinds: z.array(z.string()).default([]),
  }),
})

export type ComponentRecord = z.infer<typeof componentRecordSchema>
export type ProvenanceEntry = z.infer<typeof provenanceSchema>

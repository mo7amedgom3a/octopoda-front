/**
 * Inspector form model: the kind's JSON Schema + field hints (`GET …/components/{c}/ui` → `form`)
 * and the component's config → a list of field specs and a zod schema for the editable ones.
 *
 * Rules (FE-05):
 * - Hinted fields (`fieldOrder`) and required attributes come first ("primary").
 * - Scalars, enums and string lists are editable; Terraform blocks and maps are shown read-only
 *   (edit them in `.octo`).
 * - Values injected by a parent link or companion, keys the schema doesn't know, and components
 *   owned by another component are read-only, with the reason.
 */
import { z } from 'zod'

export type Widget = 'text' | 'textarea' | 'number' | 'select' | 'switch' | 'tags' | 'multi' | 'json'

export interface FieldSpec {
  key: string
  label: string
  widget: Widget
  primary: boolean
  required: boolean
  options?: string[]
  min?: number
  max?: number
  step?: number
  description?: string
  editable: boolean
  readOnlyReason?: string
}

interface JsonSchemaProp {
  type?: string | string[]
  enum?: unknown[]
  items?: JsonSchemaProp
  properties?: Record<string, JsonSchemaProp>
  additionalProperties?: unknown
  description?: string
  minimum?: number
  maximum?: number
  'x-tf-block'?: string
}

interface FieldHint {
  label?: string
  widget?: string
  min?: number
  max?: number
  step?: number
  options?: string[]
}

export interface FormSource {
  jsonSchema: { properties?: Record<string, JsonSchemaProp>; required?: string[] }
  fields: Record<string, FieldHint>
  fieldOrder: string[]
}

export interface ConfigSource {
  effective: Record<string, unknown>
  overrides: Record<string, unknown>
  injected: Record<string, unknown>
}

/** Computed or provider-managed attributes that make no sense to edit in a design tool. */
const HIDDEN = new Set(['id', 'arn', 'tags_all', 'region', 'timeouts'])

const humanize = (key: string) =>
  key
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\bid(s)?\b/gi, (m) => m.toUpperCase())

function widgetFor(prop: JsonSchemaProp | undefined, hint: FieldHint | undefined): Widget {
  const type = Array.isArray(prop?.type) ? prop.type.find((t) => t !== 'null') : prop?.type
  if (!prop) return 'json'
  if (prop['x-tf-block'] || type === 'object') return 'json'
  if (type === 'boolean') return 'switch'
  if (type === 'number' || type === 'integer') return 'number'
  if (type === 'string') {
    if (hint?.widget === 'textarea') return 'textarea'
    if (hint?.widget === 'select' && hint.options?.length) return 'select'
    return prop.enum || hint?.options?.length ? 'select' : 'text'
  }
  if (type === 'array') {
    const item = prop.items
    const itemType = Array.isArray(item?.type) ? item.type[0] : item?.type
    if (itemType !== 'string') return 'json'
    return item?.enum || hint?.options ? 'multi' : 'tags'
  }
  return 'json'
}

export function describeFields(
  form: FormSource,
  config: ConfigSource,
  opts: { readOnly?: string } = {},
): FieldSpec[] {
  const props = form.jsonSchema.properties ?? {}
  const required = new Set(form.jsonSchema.required ?? [])
  const primaryKeys = [...new Set([...form.fieldOrder, ...(form.jsonSchema.required ?? [])])]
  const seen = new Set<string>()
  const out: FieldSpec[] = []

  const add = (key: string, primary: boolean) => {
    if (seen.has(key)) return
    seen.add(key)
    const prop = props[key]
    const hint = form.fields[key]
    const widget = widgetFor(prop, hint)
    let readOnlyReason: string | undefined = opts.readOnly
    if (!readOnlyReason && !prop)
      readOnlyReason = 'Not in the catalog schema for this kind. Edit it in .octo.'
    if (!readOnlyReason && key in config.injected)
      readOnlyReason = 'Set by a linked component (parent or companion).'
    if (!readOnlyReason && widget === 'json')
      readOnlyReason = 'Nested Terraform block. Edit it in .octo.'
    const options = (
      hint?.options ??
      (prop?.enum as string[] | undefined) ??
      (prop?.items?.enum as string[] | undefined)
    )?.map(String)
    out.push({
      key,
      label: hint?.label ?? humanize(key),
      widget,
      primary,
      required: required.has(key),
      options,
      min: hint?.min ?? prop?.minimum,
      max: hint?.max ?? prop?.maximum,
      step: hint?.step,
      description: prop?.description?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'),
      editable: !readOnlyReason,
      readOnlyReason,
    })
  }

  for (const key of primaryKeys) if (props[key] || key in config.effective) add(key, true)
  // Anything with a value comes next, then the rest of the schema.
  for (const key of Object.keys(config.effective)) if (!HIDDEN.has(key)) add(key, false)
  for (const key of Object.keys(props).sort()) if (!HIDDEN.has(key)) add(key, false)
  return out
}

/**
 * Zod schema for the editable fields (values as the widgets produce them). Required attributes are
 * not enforced here: the backend reports a missing one as a warning, because a parent link, a
 * companion or the exporter may supply it. Only real constraints (number ranges) block a save.
 */
export function formSchema(fields: FieldSpec[]) {
  const shape: Record<string, z.ZodType> = {}
  for (const f of fields) {
    if (!f.editable) continue
    switch (f.widget) {
      case 'number': {
        let n = z.number({ error: `${f.label} must be a number` })
        if (f.min != null) n = n.min(f.min, `${f.label} must be at least ${f.min}`)
        if (f.max != null) n = n.max(f.max, `${f.label} must be at most ${f.max}`)
        shape[f.key] = n.nullable().optional()
        break
      }
      case 'switch':
        shape[f.key] = z.boolean().nullable().optional()
        break
      case 'select':
      case 'textarea':
        shape[f.key] = z.string().nullable().optional()
        break
      case 'tags':
      case 'multi':
        shape[f.key] = z.array(z.string()).nullable().optional()
        break
      default:
        shape[f.key] = z.string().nullable().optional()
    }
  }
  return z.object(shape)
}

/** Form values from the effective config (missing → null, so inputs stay controlled). */
export function initialValues(fields: FieldSpec[], effective: Record<string, unknown>) {
  const values: Record<string, unknown> = {}
  for (const f of fields) {
    if (!f.editable) continue
    const v = effective[f.key]
    values[f.key] = v === undefined ? (f.widget === 'text' ? '' : null) : v
  }
  return values
}

/** Only what changed, as `update.config` (null = remove the override, back to the default). */
export function changedConfig(
  fields: FieldSpec[],
  initial: Record<string, unknown>,
  next: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    if (!f.editable) continue
    const before = initial[f.key] ?? null
    let after = next[f.key] ?? null
    if (after === '') after = null
    if (JSON.stringify(before === '' ? null : before) !== JSON.stringify(after)) out[f.key] = after
  }
  return out
}

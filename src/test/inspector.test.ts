import {
  describeProvenance,
  editsOf,
  fieldHistory,
  pathLabel,
  provenanceSource,
} from '@/features/component-record'
import { changedConfig, describeFields, formSchema, initialValues } from '@/sdui'

const form = {
  jsonSchema: {
    required: ['function_name', 'role'],
    properties: {
      function_name: { type: 'string' },
      role: { type: 'string' },
      runtime: { type: 'string', enum: ['python3.12', 'nodejs22.x'] },
      memory_size: { type: 'number' },
      publish: { type: 'boolean' },
      architectures: { type: 'array', items: { type: 'string' } },
      environment: { type: 'array', items: { type: 'object' }, 'x-tf-block': 'list' },
      tags_all: { type: 'object' },
      vpc_id: { type: 'string' },
      description: { type: 'string' },
      endpoint_mode: { type: 'string' },
    },
  },
  fields: {
    memory_size: { label: 'Memory (MB)', widget: 'number', min: 128, max: 10240 },
    runtime: { label: 'Runtime' },
    description: { label: 'Description', widget: 'textarea' },
    endpoint_mode: { label: 'Endpoint mode', widget: 'select', options: ['public', 'private'] },
  },
  fieldOrder: ['runtime', 'memory_size', 'environment'],
}
const config = {
  effective: { memory_size: 512, runtime: 'python3.12', publish: false, legacy_flag: 'x' },
  overrides: { runtime: 'python3.12' },
  injected: { vpc_id: 'from-parent' },
}

describe('inspector form model', () => {
  const fields = describeFields(form, config)
  const by = (k: string) => fields.find((f) => f.key === k)!

  it('orders hinted and required fields first and picks widgets', () => {
    expect(fields.filter((f) => f.primary).map((f) => f.key)).toEqual([
      'runtime',
      'memory_size',
      'environment',
      'function_name',
      'role',
    ])
    expect(by('runtime').widget).toBe('select')
    expect(by('memory_size')).toMatchObject({ widget: 'number', label: 'Memory (MB)', min: 128 })
    expect(by('publish').widget).toBe('switch')
    expect(by('architectures').widget).toBe('tags')
    expect(by('description').widget).toBe('textarea')
    expect(by('endpoint_mode')).toMatchObject({
      widget: 'select',
      options: ['public', 'private'],
    })
    expect(fields.find((f) => f.key === 'tags_all')).toBeUndefined()
  })

  it('makes blocks, unknown keys and injected values read-only with a reason', () => {
    expect(by('environment')).toMatchObject({
      editable: false,
      readOnlyReason: expect.stringContaining('.octo'),
    })
    expect(by('legacy_flag')).toMatchObject({
      editable: false,
      readOnlyReason: expect.stringContaining('catalog'),
    })
    expect(by('vpc_id')).toMatchObject({
      editable: false,
      readOnlyReason: expect.stringContaining('linked'),
    })
    expect(
      describeFields(form, config, { readOnly: 'Needs the engineer role' }).every(
        (f) => !f.editable,
      ),
    ).toBe(true)
  })

  it('validates ranges but not required attributes (the server only warns)', () => {
    const schema = formSchema(fields)
    expect(schema.safeParse({ memory_size: 64 }).success).toBe(false)
    expect(schema.safeParse({ memory_size: 1024, function_name: null }).success).toBe(true)
  })

  it('sends only what changed; clearing a field removes the override', () => {
    const initial = initialValues(fields, config.effective)
    expect(initial.function_name).toBe('')
    expect(changedConfig(fields, initial, { ...initial, memory_size: 1024 })).toEqual({
      memory_size: 1024,
    })
    expect(changedConfig(fields, initial, { ...initial, runtime: null })).toEqual({ runtime: null })
    expect(changedConfig(fields, initial, { ...initial, function_name: '' })).toEqual({})
  })
})

describe('provenance wording', () => {
  const entry = (path: string, source: string, revision: number, ref: string | null = null) => ({
    path,
    authority: 'user',
    source,
    ref,
    changeSetId: `cs_${revision}`,
    revision,
    actor: { type: 'user', id: 'usr_1', name: 'Ada' },
    recordedAt: `2026-12-01T00:0${revision}:00Z`,
  })
  const entries = [
    entry('/', 'terraform-import', 1),
    entry('/overrides/timeout', 'terraform-import', 1),
    entry('/overrides/memory_size', 'canvas', 2),
    entry('/name', 'canvas', 2),
  ]

  it('says where a change came from in plain words', () => {
    expect(describeProvenance(entries[0]!)).toBe('Imported from Terraform')
    expect(describeProvenance(entry('/', 'terraform-import', 1, 'uploads/plan.json#3'))).toBe(
      'Imported from plan.json',
    )
    expect(describeProvenance(entries[2]!)).toBe('Edited on canvas')
    expect(provenanceSource('terraform-import')).toBe('import')
    expect(pathLabel('/overrides/a~1b')).toBe('a/b')
  })

  it('finds a field history and groups edits by change set', () => {
    expect(fieldHistory(entries, 'memory_size').map((e) => e.source)).toEqual(['canvas'])
    expect(fieldHistory(entries, 'runtime').map((e) => e.path)).toEqual(['/'])
    expect(editsOf(entries).map((e) => e.paths)).toEqual([
      ['memory_size', 'name'],
      ['created', 'timeout'],
    ])
  })
})

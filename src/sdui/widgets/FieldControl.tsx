import { CodeBlock } from '@/components/data'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'

import type { FieldSpec } from '../form/fields'
import { TagInput } from './TagInput'

const UNSET = '__default__'

/** One inspector field, chosen by the spec's widget. Read-only fields render their value. */
export function FieldControl({
  spec,
  value,
  onChange,
  invalid,
}: {
  spec: FieldSpec
  value: unknown
  onChange: (value: unknown) => void
  invalid?: boolean
}) {
  const id = `field-${spec.key}`
  const disabled = !spec.editable
  switch (spec.widget) {
    case 'number':
      return (
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={spec.min}
          max={spec.max}
          step={spec.step ?? 'any'}
          disabled={disabled}
          aria-invalid={invalid}
          value={value == null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
          className="tabular h-7 font-mono text-sm"
        />
      )
    case 'switch':
      return (
        <Switch id={id} disabled={disabled} checked={Boolean(value)} onCheckedChange={onChange} />
      )
    case 'select':
      return (
        <Select
          disabled={disabled}
          value={value == null || value === '' ? UNSET : String(value)}
          onValueChange={(v) => onChange(v === UNSET ? null : v)}
        >
          <SelectTrigger
            id={id}
            size="sm"
            className="w-full font-mono text-sm"
            aria-invalid={invalid}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {!spec.required && (
              <SelectItem value={UNSET} className="text-ink-3">
                Default
              </SelectItem>
            )}
            {(spec.options ?? []).map((o) => (
              <SelectItem key={o} value={o} className="font-mono">
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    case 'textarea':
      return (
        <Textarea
          id={id}
          disabled={disabled}
          aria-invalid={invalid}
          value={value == null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-20 font-mono text-sm"
        />
      )
    case 'multi': {
      const current = new Set((value as string[] | null) ?? [])
      return (
        <div className="flex flex-wrap gap-x-4 gap-y-1.5" id={id}>
          {(spec.options ?? []).map((o) => (
            <label key={o} className="flex items-center gap-1.5 font-mono text-xs">
              <Checkbox
                disabled={disabled}
                checked={current.has(o)}
                onCheckedChange={(c) => {
                  const next = new Set(current)
                  if (c) next.add(o)
                  else next.delete(o)
                  onChange([...next])
                }}
              />
              {o}
            </label>
          ))}
        </div>
      )
    }
    case 'tags':
      return (
        <TagInput
          id={id}
          value={value as string[] | null}
          onChange={onChange}
          disabled={disabled}
          invalid={invalid}
        />
      )
    case 'json':
      return value === undefined || value === null ? (
        <span className="text-ink-4 text-xs">Not set</span>
      ) : (
        <CodeBlock code={value} maxHeight={160} className="text-2xs" />
      )
    default:
      return (
        <Input
          id={id}
          disabled={disabled}
          aria-invalid={invalid}
          value={value == null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 font-mono text-sm"
        />
      )
  }
}

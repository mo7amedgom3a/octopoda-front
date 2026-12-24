import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronRight, Lock, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'

import { ErrorState } from '@/components/feedback'
import {
  changedConfig,
  describeFields,
  FieldControl,
  type FieldSpec,
  formSchema,
  initialValues,
} from '@/sdui'
import { submitUiActions } from '@/services/changeset.service'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import type { ComponentRecord } from '../api/schema'
import { fieldHistory } from '../provenance'
import { FieldHistory } from './FieldHistory'
import { Section } from './Section'

const HANDLE = /^[a-z][a-z0-9-]*$/

/**
 * Name, handle and the kind's settings. Saving sends one `update` action with only what changed;
 * clearing a field removes the override (back to the catalog default).
 */
export function ConfigForm({ record, readOnly }: { record: ComponentRecord; readOnly?: string }) {
  const c = record.component
  const fields = useMemo(
    () =>
      describeFields(
        {
          jsonSchema: record.form.jsonSchema as Parameters<typeof describeFields>[0]['jsonSchema'],
          fields: record.form.fields,
          fieldOrder: record.form.fieldOrder,
        },
        record.config,
        { readOnly },
      ),
    [record.form, record.config, readOnly],
  )
  const schema = useMemo(
    () =>
      formSchema(fields).extend({
        name: z.string().trim().min(1, 'Name is required').max(120),
        handle: z
          .string()
          .trim()
          .regex(HANDLE, 'Lowercase letters, numbers and dashes, starting with a letter'),
      }),
    [fields],
  )
  const initial = useMemo(
    () => ({ name: c.name, handle: c.handle, ...initialValues(fields, record.config.effective) }),
    [c.name, c.handle, fields, record.config.effective],
  )

  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema as z.ZodType<Record<string, unknown>, Record<string, unknown>>),
    defaultValues: initial,
    mode: 'onChange',
  })
  const { isDirty, isSubmitting, errors } = form.formState

  // A newer record (someone else's change, or ours confirmed): take it, unless the person is editing.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(initial)
  }, [initial, form])

  const [serverError, setServerError] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const submit = form.handleSubmit(
    async (values) => {
      setServerError(null)
      const config = changedConfig(fields, initial, values)
      const name = String(values.name).trim()
      const handle = String(values.handle).trim()
      const result = await submitUiActions(
        [
          {
            type: 'update',
            componentId: c.id,
            config,
            name: name !== c.name ? name : null,
            handle: handle !== c.handle ? handle : null,
          },
        ],
        { label: `Edit ${c.name}`, quiet: true },
      )
      if (result.ok) form.reset(values)
      else if (result.reason !== 'conflict' && result.reason !== 'cancelled')
        setServerError(result.message)
    },
    (invalid) => {
      // The error may be scrolled out of view (or under "More attributes"): bring it up.
      const key = Object.keys(invalid)[0]
      if (!key) return
      if (!fields.find((f) => f.key === key)?.primary) setShowAll(true)
      requestAnimationFrame(() =>
        document
          .querySelector(`[data-field="${key}"]`)
          ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      )
    },
  )

  const resetToDefault = (key: string) =>
    void submitUiActions([{ type: 'update', componentId: c.id, config: { [key]: null } }], {
      label: `Reset ${key}`,
    })

  const primary = fields.filter((f) => f.primary)
  const rest = fields.filter((f) => !f.primary)
  const disabled = Boolean(readOnly)

  return (
    <form onSubmit={submit} className="contents" aria-label="Component settings">
      <Section title="Identity">
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="field-name" className="text-xs">
              Name
            </Label>
            <Input
              id="field-name"
              disabled={disabled}
              className="h-7 text-sm"
              {...form.register('name')}
            />
            <FieldError message={errors.name?.message} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="field-handle" className="text-xs">
              Handle
            </Label>
            <Input
              id="field-handle"
              disabled={disabled}
              className="h-7 font-mono text-sm"
              {...form.register('handle')}
            />
            <FieldError message={errors.handle?.message} />
          </div>
        </div>
      </Section>

      <Section title="Settings">
        <div className="space-y-3">
          {primary.map((f) => (
            <FieldRow key={f.key} spec={f} record={record} form={form} onReset={resetToDefault} />
          ))}
          {primary.length === 0 && <p className="text-ink-3 text-xs">This kind has no settings.</p>}
        </div>
        {rest.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="text-ink-3 hover:text-ink mt-3 flex items-center gap-1 text-xs"
            >
              <ChevronRight
                className={cn('size-3.5 transition-transform', showAll && 'rotate-90')}
              />
              {showAll ? 'Fewer attributes' : `More attributes (${rest.length})`}
            </button>
            {showAll && (
              <div className="mt-3 space-y-3">
                {rest.map((f) => (
                  <FieldRow
                    key={f.key}
                    spec={f}
                    record={record}
                    form={form}
                    onReset={resetToDefault}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </Section>

      {serverError && (
        <div className="px-3 pb-3">
          <ErrorState compact error={new Error(serverError)} />
        </div>
      )}

      {isDirty && !disabled && (
        <div className="bg-surface sticky bottom-0 z-10 flex items-center justify-end gap-2 border-t px-3 py-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => form.reset(initial)}>
            Discard
          </Button>
          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      )}
    </form>
  )
}

function FieldRow({
  spec,
  record,
  form,
  onReset,
}: {
  spec: FieldSpec
  record: ComponentRecord
  form: ReturnType<typeof useForm<Record<string, unknown>>>
  onReset: (key: string) => void
}) {
  const overridden = spec.key in record.config.overrides
  const hasDefault = spec.key in record.config.defaults
  const history = overridden ? fieldHistory(record.provenance, spec.key) : []
  const error = form.formState.errors[spec.key]?.message as string | undefined
  return (
    <div className="space-y-1" data-field={spec.key}>
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor={`field-${spec.key}`}
          className="min-w-0 truncate text-xs"
          title={spec.description}
        >
          {spec.label}
          {spec.required && <span className="text-diff-removed-fg"> *</span>}
          {!spec.editable && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Lock className="text-ink-4 size-3" aria-label={spec.readOnlyReason} />
              </TooltipTrigger>
              <TooltipContent>{spec.readOnlyReason}</TooltipContent>
            </Tooltip>
          )}
        </Label>
        <div className="flex shrink-0 items-center gap-2">
          {overridden ? (
            <FieldHistory label={spec.label} entries={history} />
          ) : (
            hasDefault && <span className="text-2xs text-ink-4">Default</span>
          )}
          {overridden && hasDefault && spec.editable && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onReset(spec.key)}
                  className="text-ink-4 hover:text-ink"
                  aria-label={`Reset ${spec.label} to the default`}
                >
                  <RotateCcw className="size-3" />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                Reset to default ({String(JSON.stringify(record.config.defaults[spec.key]))})
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
      {spec.editable ? (
        <Controller
          name={spec.key}
          control={form.control}
          render={({ field }) => (
            <FieldControl
              spec={spec}
              value={field.value}
              onChange={field.onChange}
              invalid={Boolean(error)}
            />
          )}
        />
      ) : (
        <FieldControl spec={spec} value={record.config.effective[spec.key]} onChange={() => {}} />
      )}
      <FieldError message={error} />
    </div>
  )
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-2xs text-diff-removed-fg">{message}</p> : null
}

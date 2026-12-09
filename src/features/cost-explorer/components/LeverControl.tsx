import { LineChart as CurveIcon, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import type { LeverOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'

import { leverText, sameValue, sliderScale, toLeverValue } from '../lib/levers'
import type { LeverValue } from '../store'

/**
 * One cost lever: a select for options (with the hourly rate), a switch for on/off, a slider plus
 * a number field for amounts. `changed` marks a value that differs from the saved architecture;
 * the reset button drops it from the scenario.
 */
export function LeverControl({
  lever,
  anchor,
  changed,
  focused,
  disabled,
  onChange,
  onReset,
  onFocus,
}: {
  lever: LeverOut
  /** The saved value: amount sliders are scaled around it. */
  anchor?: LeverValue | null
  changed: boolean
  focused?: boolean
  disabled?: boolean
  onChange: (value: LeverValue) => void
  onReset: () => void
  onFocus?: () => void
}) {
  const id = `lever-${lever.key}`
  return (
    <div
      className={cn('flex flex-col gap-1.5 rounded-md px-2 py-1.5', focused && 'bg-sunken')}
      data-testid={`lever-${lever.key}`}
    >
      <div className="flex items-center gap-1.5">
        <label htmlFor={id} className="text-ink-2 min-w-0 flex-1 truncate text-xs">
          {lever.label}
          {lever.source === 'usage' && <span className="text-ink-3"> · workload</span>}
        </label>
        {changed && (
          <span className="bg-chart-1 size-1.5 shrink-0 rounded-full" aria-label="Changed" />
        )}
        {onFocus && (
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label={`Show how ${lever.label.toLowerCase()} moves the cost`}
            aria-pressed={focused}
            onClick={onFocus}
          >
            <CurveIcon className="size-3.5" />
          </Button>
        )}
        {changed && (
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label={`Reset ${lever.label.toLowerCase()}`}
            onClick={onReset}
          >
            <RotateCcw className="size-3.5" />
          </Button>
        )}
      </div>
      <LeverInput id={id} lever={lever} anchor={anchor} disabled={disabled} onChange={onChange} />
    </div>
  )
}

function LeverInput({
  id,
  lever,
  anchor,
  disabled,
  onChange,
}: {
  id: string
  lever: LeverOut
  anchor?: LeverValue | null
  disabled?: boolean
  onChange: (value: LeverValue) => void
}) {
  if (lever.kind === 'bool') {
    return (
      <div className="flex items-center gap-2">
        <Switch
          id={id}
          size="sm"
          checked={Boolean(lever.current)}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked)}
        />
        <span className="text-ink-3 text-xs">{leverText(lever, Boolean(lever.current))}</span>
      </div>
    )
  }
  if (lever.kind === 'enum') {
    const current = String(lever.current ?? '')
    const listed = lever.options ?? []
    const options = listed.some((o) => o.value === current)
      ? listed
      : [{ value: current, unitPrice: null }, ...listed]
    return (
      <Select
        value={current}
        disabled={disabled}
        onValueChange={(v) => onChange(toLeverValue(lever, v))}
      >
        <SelectTrigger id={id} size="sm" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <span className="flex w-full items-baseline gap-3">
                <span className="flex-1">{option.value}</span>
                {option.unitPrice != null && (
                  <span className="tabular text-ink-3 text-2xs">
                    $
                    {option.unitPrice < 0.01
                      ? option.unitPrice.toFixed(4)
                      : option.unitPrice.toFixed(3)}
                    /h
                  </span>
                )}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }
  return (
    <NumberLever id={id} lever={lever} anchor={anchor} disabled={disabled} onChange={onChange} />
  )
}

function NumberLever({
  id,
  lever,
  anchor,
  disabled,
  onChange,
}: {
  id: string
  lever: LeverOut
  anchor?: LeverValue | null
  disabled?: boolean
  onChange: (value: LeverValue) => void
}) {
  const current = Number(lever.current ?? lever.default ?? 0)
  const scale = sliderScale(lever, current, Number(anchor ?? current))
  // An edit in progress belongs to the value it started from; when that value moves (a slider, a
  // reset, another tab) the field follows it again.
  const [edit, setEdit] = useState<{ text: string; from: number } | null>(null)
  const draft = edit && edit.from === current ? edit.text : String(current)

  function commit(text: string) {
    setEdit(null)
    const n = Number(text)
    if (text.trim() === '' || !Number.isFinite(n)) return
    const bounded = Math.min(lever.max ?? n, Math.max(lever.min ?? n, n))
    if (!sameValue(bounded, current)) onChange(toLeverValue(lever, bounded))
  }

  return (
    <div className="flex items-center gap-2">
      <Slider
        aria-label={lever.label}
        className="flex-1"
        min={scale.min}
        max={scale.max}
        step={scale.step}
        value={[scale.toPosition(current)]}
        disabled={disabled}
        onValueChange={([position]) => {
          if (position === undefined) return
          const value = scale.toValue(position)
          if (!sameValue(value, current)) onChange(toLeverValue(lever, value))
        }}
      />
      <div className="flex w-32 items-center gap-1">
        <Input
          id={id}
          inputMode="decimal"
          className="tabular h-7 px-2 text-right text-xs"
          value={draft}
          disabled={disabled}
          onChange={(e) => setEdit({ text: e.target.value, from: current })}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit((e.target as HTMLInputElement).value)
          }}
        />
        {lever.unit && <span className="text-ink-3 text-2xs w-12 truncate">{lever.unit}</span>}
      </div>
    </div>
  )
}

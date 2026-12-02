import { CircleCheck, CircleX, TriangleAlert } from 'lucide-react'

import { cn } from '@/shared/lib/utils'

const VERDICT = {
  pass: { icon: CircleCheck, label: 'Pass', tone: 'text-verdict-pass' },
  warn: { icon: TriangleAlert, label: 'Warn', tone: 'text-verdict-warn' },
  fail: { icon: CircleX, label: 'Fail', tone: 'text-verdict-fail' },
} as const

export type Verdict = keyof typeof VERDICT

export function VerdictPill({ verdict, className }: { verdict: string; className?: string }) {
  const v = VERDICT[verdict as Verdict] ?? VERDICT.warn
  const Icon = v.icon
  return (
    <span
      className={cn(
        'border-border bg-surface text-2xs inline-flex h-5 items-center gap-1 rounded-full border px-2 font-medium',
        className,
      )}
    >
      <Icon className={cn('size-3', v.tone)} aria-hidden />
      {v.label}
    </span>
  )
}

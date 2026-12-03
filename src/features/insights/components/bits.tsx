import { Link } from '@tanstack/react-router'

import { StatusBadge } from '@/components/status'
import { SEVERITY_ORDER } from '@/components/charts'
import type { CostStatus, SeverityCountsOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'

import { COST_STATUS_LABEL } from '../lib/present'

/** Architecture name linking to its overview, with the project underneath. */
export function ArchName({
  id,
  name,
  projectName,
  className,
}: {
  id: string
  name: string
  projectName?: string
  className?: string
}) {
  return (
    <span className={cn('flex min-w-0 flex-col', className)}>
      <Link
        to="/architectures/$architectureId/overview"
        params={{ architectureId: id }}
        className="hover:text-ink truncate font-medium hover:underline"
      >
        {name}
      </Link>
      {projectName && <span className="text-2xs text-ink-3 truncate">{projectName}</span>}
    </span>
  )
}

/** Non-zero severities as chips (critical, high, medium); "None" when clean. */
export function SeverityChips({
  findings,
  scanned = true,
}: {
  findings: SeverityCountsOut
  scanned?: boolean
}) {
  if (!scanned) return <span className="text-2xs text-ink-4">Not scanned</span>
  const shown = SEVERITY_ORDER.slice(0, 3).filter((s) => (findings[s] ?? 0) > 0)
  if (!shown.length) return <span className="text-2xs text-ink-3">None open</span>
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map((s) => (
        <StatusBadge key={s} kind="severity" value={s} count={findings[s]} />
      ))}
    </span>
  )
}

export function CostStatusNote({ status }: { status: CostStatus }) {
  return <span className="text-2xs text-ink-3">{COST_STATUS_LABEL[status]}</span>
}

import { Link } from '@tanstack/react-router'

import { CostValue, IdChip, KindIcon } from '@/components/data'
import { StatusBadge } from '@/components/status'
import { Badge } from '@/shared/ui/badge'

import type { ComponentRecord } from '../api/schema'

const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const

export function RecordHeader({
  arcId,
  record,
  category,
}: {
  arcId: string
  record: ComponentRecord
  category?: string | null
}) {
  const c = record.component
  const findings = record.badges.findings
  const open = SEVERITIES.filter((s) => (findings[s] ?? 0) > 0)
  return (
    <header className="space-y-2 px-3 pt-3 pb-3">
      <div className="flex items-start gap-2.5">
        <KindIcon src={c.iconUrl} category={category} label={c.displayName} size={28} />
        <div className="min-w-0 flex-1">
          <h2 className="text-md truncate font-medium" title={c.name}>
            {c.name}
          </h2>
          <p className="text-ink-3 truncate text-xs">{c.displayName}</p>
        </div>
        {c.lifecycle !== 'active' && <Badge variant="outline">{c.lifecycle}</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <IdChip value={c.id} />
        {open.map((s) => (
          <Link
            key={s}
            to="/architectures/$architectureId/evidence"
            params={{ architectureId: arcId }}
          >
            <StatusBadge kind="severity" value={s} count={findings[s]} />
          </Link>
        ))}
        {record.badges.monthlyCostCents != null && (
          <span className="bg-sunken text-2xs rounded-full px-2 py-0.5">
            <CostValue cents={record.badges.monthlyCostCents} />
          </span>
        )}
      </div>
      {c.owner && (
        <p className="bg-sunken text-ink-2 rounded-sm px-2 py-1.5 text-xs">
          Managed by <span className="font-mono">{c.owner.handle}</span>. Its settings follow its
          owner.
        </p>
      )}
    </header>
  )
}

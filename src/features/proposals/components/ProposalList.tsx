import { useQuery } from '@tanstack/react-query'
import { Inbox } from 'lucide-react'

import { RelativeTime } from '@/components/data'
import { EmptyState } from '@/components/feedback'
import { DiffChip, ProvenanceTag } from '@/components/status'
import type { ProposalOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'

import { changeSetQuery } from '../api/queries'
import { diffCounts, proposalSource, STATUS_LABEL } from '../lib/source'

/** Inbox rows: title, source, diff, who and when. Open ones carry no status chip (that's the default). */
export function ProposalList({
  proposals,
  activeId,
  onOpen,
  emptyText = 'Nothing to review. Agent, MCP and import proposals land here.',
  dense,
}: {
  proposals: ProposalOut[]
  activeId?: string
  onOpen: (p: ProposalOut) => void
  emptyText?: string
  dense?: boolean
}) {
  if (proposals.length === 0)
    return (
      <EmptyState icon={Inbox} title="No proposals" description={emptyText} className="py-10" />
    )
  return (
    <ul className="divide-y" aria-label="Proposals">
      {proposals.map((p) => (
        <ProposalRow key={p.id} p={p} active={p.id === activeId} onOpen={onOpen} dense={dense} />
      ))}
    </ul>
  )
}

function ProposalRow({
  p,
  active,
  onOpen,
  dense,
}: {
  p: ProposalOut
  active: boolean
  onOpen: (p: ProposalOut) => void
  dense?: boolean
}) {
  const cs = useQuery(changeSetQuery(p.changeSetId))
  const src = proposalSource(p, cs.data)
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(p)}
        className={cn(
          'hover:bg-muted/60 flex w-full flex-col gap-1.5 text-left transition-colors',
          dense ? 'px-3 py-2.5' : 'px-4 py-3',
          active && 'bg-muted',
        )}
        aria-current={active || undefined}
      >
        <span className="flex w-full items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.title}</span>
          {p.status !== 'open' && (
            <Badge variant="secondary" className="shrink-0">
              {STATUS_LABEL[p.status]}
            </Badge>
          )}
        </span>
        <span className="text-2xs text-ink-3 flex w-full flex-wrap items-center gap-2">
          <ProvenanceTag source={src.source} detail={src.detail} />
          <DiffChip {...diffCounts(p)} />
          <span className="truncate">
            {p.createdBy.name ?? p.createdBy.id} · <RelativeTime value={p.createdAt} />
          </span>
        </span>
      </button>
    </li>
  )
}

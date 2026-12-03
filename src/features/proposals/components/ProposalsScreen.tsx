import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import { PageStates } from '@/components/feedback'
import { Page } from '@/components/layout'
import type { ProposalOut } from '@/shared/api/sdk'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import { proposalsQuery } from '../api/queries'
import { ProposalList } from './ProposalList'

type Filter = 'open' | 'accepted' | 'rejected' | 'all'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
]

/** The inbox page: every proposal for the architecture; opening one reviews it on the canvas. */
export function ProposalsScreen({ arcId }: { arcId: string }) {
  const navigate = useNavigate()
  const list = useQuery(proposalsQuery(arcId))
  const [filter, setFilter] = useState<Filter>('open')
  const all = list.data ?? []
  const count = (f: Filter) => (f === 'all' ? all.length : all.filter((p) => p.status === f).length)
  const shown = filter === 'all' ? all : all.filter((p) => p.status === filter)
  const open = (p: ProposalOut) =>
    void navigate({
      to: '/architectures/$architectureId',
      params: { architectureId: arcId },
      search: { proposal: p.id },
    })
  return (
    <Page
      title="Proposals"
      description="Agent, MCP, import and restore changes wait here until a person accepts them."
      toolbar={
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList>
            {FILTERS.map((f) => (
              <TabsTrigger key={f.value} value={f.value}>
                {f.label}
                <span className="text-ink-3 tabular ml-1">{count(f.value)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    >
      <PageStates query={list}>
        {() => (
          <div className="rounded-lg border">
            <ProposalList
              proposals={shown}
              onOpen={open}
              emptyText={
                filter === 'open'
                  ? 'Nothing to review. Agent, MCP and import proposals land here.'
                  : 'None yet.'
              }
            />
          </div>
        )}
      </PageStates>
    </Page>
  )
}

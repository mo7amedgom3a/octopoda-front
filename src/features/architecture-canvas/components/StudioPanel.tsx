import { useQuery } from '@tanstack/react-query'
import { Loader2, MousePointerClick } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { EmptyState } from '@/components/feedback'
import { ComponentRecord } from '@/features/component-record'
import { onAgentAsk, onMention } from '@/shared/lib/agent-commands'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { useDisplayGraph, useGraphStore } from '@/stores/graph'

import { architectureQuery } from '../api/queries'

/**
 * Right studio panel: Record · Agent · Proposals (README §7). Record is the inspector (FE-05);
 * the route supplies the Agent (FE-07) and Proposals (FE-06) tabs. Opening a proposal for review
 * switches to its tab.
 */
export function StudioPanel({
  arcId,
  agent,
  proposals,
  reviewing = false,
  openProposals = 0,
}: {
  arcId: string
  agent?: ReactNode
  proposals?: ReactNode
  reviewing?: boolean
  openProposals?: number
}) {
  const [tab, setTab] = useState(reviewing ? 'proposals' : 'record')
  const [wasReviewing, setWasReviewing] = useState(reviewing)
  if (reviewing !== wasReviewing) {
    setWasReviewing(reviewing)
    if (reviewing) setTab('proposals')
  }
  // A request for the agent from the canvas ("Organize with AI") opens the Agent tab.
  useEffect(
    () =>
      onAgentAsk((ask) => {
        if (ask.arcId === arcId && agent) setTab('agent')
      }),
    [arcId, agent],
  )
  useEffect(
    () =>
      onMention((id) => {
        if (id === arcId && agent) setTab('agent')
      }),
    [arcId, agent],
  )
  const focusId = useGraphStore((s) => s.selection.focusId)
  const count = useGraphStore((s) => s.selection.ids.length)
  const graph = useDisplayGraph()
  const component = focusId ? graph?.components[focusId] : undefined
  const arc = useQuery(architectureQuery(arcId))
  // A component just dropped has no record until the server confirms it.
  const confirmed = component && !/^(new_|tmp_)/.test(component.id)
  return (
    <Tabs value={tab} onValueChange={setTab} className="flex h-full min-h-0 flex-col gap-0">
      <div className="border-b px-3 py-2">
        <TabsList className="w-full">
          <TabsTrigger value="record">Record</TabsTrigger>
          <TabsTrigger value="agent">Agent</TabsTrigger>
          <TabsTrigger value="proposals">
            Proposals
            {openProposals > 0 && (
              <span className="bg-ink text-surface tabular text-2xs ml-1 rounded-full px-1.5 leading-4">
                {openProposals}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="record" className="min-h-0 flex-1 overflow-auto">
        {component && confirmed ? (
          <ComponentRecord
            arcId={arcId}
            componentId={component.id}
            archived={Boolean(arc.data?.archivedAt)}
          />
        ) : component ? (
          <p className="text-ink-3 flex items-center gap-2 p-3 text-sm">
            <Loader2 className="size-4 animate-spin" /> Saving {component.name}…
          </p>
        ) : (
          <EmptyState
            icon={MousePointerClick}
            title={count > 1 ? `${count} components selected` : 'Nothing selected'}
            description={count > 1 ? undefined : 'Select a component to see its record.'}
            className="py-10"
          />
        )}
      </TabsContent>
      <TabsContent value="agent" className="min-h-0 flex-1 overflow-hidden">
        {agent ?? <p className="text-ink-3 p-3 text-sm">The agent arrives with FE-07.</p>}
      </TabsContent>
      <TabsContent value="proposals" className="min-h-0 flex-1 overflow-auto">
        {proposals}
      </TabsContent>
    </Tabs>
  )
}

import { Check, ChevronDown } from 'lucide-react'

import type { AgentSpecOut } from '@/shared/api/generated/types.gen'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

/**
 * Picks the agent for the next message. The list and the words come from `GET /v1/agents`, so the
 * studio never hardcodes the agents the backend offers. The Reviewer gates a proposal that is
 * already open, and the import classifier only makes sense while the graph has `generic` kinds.
 */
export function AgentPicker({
  agents,
  value,
  onChange,
  disabled,
  reviewerAvailable,
  hasGeneric,
}: {
  agents: AgentSpecOut[]
  value: string
  onChange: (kind: string) => void
  disabled?: boolean
  reviewerAvailable: boolean
  hasGeneric: boolean
}) {
  const selected = agents.find((agent) => agent.kind === value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label={`Agent: ${selected?.name ?? value}`}
          title={selected?.description}
        >
          <span className="max-w-40 truncate">{selected?.name ?? 'Agent'}</span>
          <ChevronDown className="text-ink-3 size-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuLabel>Answer as</DropdownMenuLabel>
        {agents.map((agent) => {
          const reviewOnly = agent.kind === 'reviewer'
          const needsGeneric = agent.kind === 'classifier'
          const unavailable = (reviewOnly && !reviewerAvailable) || (needsGeneric && !hasGeneric)
          return (
            <DropdownMenuItem
              key={agent.kind}
              disabled={unavailable}
              onSelect={() => onChange(agent.kind)}
              className="flex-col items-start gap-0.5 py-2"
            >
              <span className="flex w-full items-center gap-2">
                <span className="text-sm font-medium">{agent.name}</span>
                {agent.code && <span className="text-2xs text-ink-4">{agent.code}</span>}
                {agent.kind === value && <Check className="ml-auto size-3.5" />}
              </span>
              <span className="text-2xs text-ink-3 whitespace-normal">{agent.description}</span>
              <span className="text-2xs text-ink-4">
                {needsGeneric && !hasGeneric
                  ? 'No generic components to classify.'
                  : agent.produces}
              </span>
            </DropdownMenuItem>
          )
        })}
        {!reviewerAvailable && (
          <DropdownMenuLabel className="text-2xs text-ink-4 font-normal">
            Open a proposal to use the Reviewer.
          </DropdownMenuLabel>
        )}
        {!hasGeneric && (
          <DropdownMenuLabel className="text-2xs text-ink-4 font-normal">
            The Import classifier appears when an import leaves `generic` components.
          </DropdownMenuLabel>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

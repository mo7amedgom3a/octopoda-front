import { useQuery } from '@tanstack/react-query'
import { Background, BackgroundVariant, ConnectionMode, Controls, ReactFlow } from '@xyflow/react'
import { Eye, X } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'

import { edgeTypes } from '@/canvas/edges'
import type { CanvasEdge, CanvasNode } from '@/canvas/model'
import { nodeTypes } from '@/canvas/nodes'
import { catalogQuery, viewQuery } from '@/features/architecture-canvas'
import type { KindOut, ViewOut } from '@/shared/api/sdk'
import { Button } from '@/shared/ui/button'

import { useProposalReview } from '../hooks/useProposalReview'
import type { GhostDiff } from '../lib/ghost'
import { ghostModel } from '../lib/ghost-model'

/**
 * The canvas while a proposal is open: the committed view plus the proposal drawn as a ghost
 * (green added, amber changed, red removed). Read-only, and built from a copy: the graph store is
 * never touched. Decided or unloadable proposals fall back to the normal canvas.
 */
export function ProposalCanvas({
  arcId,
  proposalId,
  onClose,
  fallback,
}: {
  arcId: string
  proposalId: string
  onClose: () => void
  fallback: ReactNode
}) {
  const review = useProposalReview(proposalId)
  const view = useQuery(viewQuery(arcId))
  const catalog = useQuery(catalogQuery())
  const p = review.proposal.data
  const diff = review.ghost?.ok ? review.ghost.diff : null
  const ready = p?.status === 'open' && diff && view.data && catalog.data
  return (
    <div className="flex h-full min-h-0 flex-col">
      {p && (
        <div
          className="bg-surface flex h-10 shrink-0 items-center gap-3 border-b px-3 text-sm"
          data-testid="review-bar"
        >
          <Eye className="text-ink-3 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            <span className="text-ink-3">{p.status === 'open' ? 'Reviewing' : 'Proposal'} · </span>
            <span className="font-medium">{p.title}</span>
          </span>
          {ready && <Legend />}
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            onClick={onClose}
            aria-label="Close review"
          >
            <X className="size-4" />
          </Button>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        {ready ? (
          <GhostFlow
            key={`${proposalId}:${view.dataUpdatedAt}:${diff.union.revision}`}
            view={view.data}
            catalog={catalog.data}
            diff={diff}
          />
        ) : (
          fallback
        )}
      </div>
    </div>
  )
}

function Legend() {
  return (
    <span className="text-2xs hidden items-center gap-2.5 font-medium md:flex" aria-hidden>
      <span className="text-diff-added-fg">+ Added</span>
      <span className="text-diff-changed-fg">~ Changed</span>
      <span className="text-diff-removed-fg">− Removed</span>
    </span>
  )
}

function GhostFlow({
  view,
  catalog,
  diff,
}: {
  view: ViewOut
  catalog: ReadonlyMap<string, KindOut>
  diff: GhostDiff
}) {
  const { nodes, edges } = useMemo(() => ghostModel(view, catalog, diff), [view, catalog, diff])
  return (
    <div className="absolute inset-0" data-testid="ghost-canvas">
      <ReactFlow<CanvasNode, CanvasEdge>
        connectionMode={ConnectionMode.Loose}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        // Room above the top row for the diff tags that sit on the node's border.
        fitView
        fitViewOptions={{
          padding: { top: '48px', right: '24px', bottom: '24px', left: '24px' },
          maxZoom: 1,
        }}
        minZoom={0.2}
        maxZoom={2}
        className="octo-canvas"
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--canvas-dot)" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  )
}

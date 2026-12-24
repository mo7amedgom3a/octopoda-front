import { Background, BackgroundVariant, ConnectionMode, Controls, ReactFlow } from '@xyflow/react'

import { edgeTypes } from '@/canvas/edges'
import { nodeTypes } from '@/canvas/nodes'
import { EmptyState, ErrorState } from '@/components/feedback'
import { Skeleton } from '@/shared/ui/skeleton'

import type { Version } from '../types'
import type { VersionFlow } from '../lib/graph'

/** The version graph, read-only. The diff is drawn by the same ghost renderer as proposals. */
export function VersionCanvas({
  flow,
  loading,
  error,
  onRetry,
  from,
  to,
  flowKey,
}: {
  flow: VersionFlow | undefined
  loading: boolean
  error: unknown
  onRetry: () => void
  from: Version | null
  to: Version | null
  /** Changes whenever the graph is laid out again (diff/graph data arrived). */
  flowKey: number
}) {
  return (
    <section
      className="bg-surface overflow-hidden rounded-lg border"
      data-testid="version-canvas-panel"
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <span className="text-sm font-medium">{to?.label ?? 'Version'}</span>
        {from && <span className="text-2xs text-ink-3">compared with {from.label}</span>}
        {from && (
          <span className="text-2xs ml-auto flex items-center gap-2.5 font-medium" aria-hidden>
            <span className="text-diff-added-fg">+ added</span>
            <span className="text-diff-changed-fg">~ changed</span>
            <span className="text-diff-removed-fg">− removed</span>
          </span>
        )}
      </div>
      <div className="relative h-[420px]" data-testid="version-canvas">
        {error ? (
          <div className="p-4">
            <ErrorState error={error} onRetry={onRetry} />
          </div>
        ) : loading || !flow ? (
          <Skeleton className="absolute inset-0 rounded-none" />
        ) : flow.nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState
              title="This version is empty"
              description="No components were recorded in this version."
            />
          </div>
        ) : (
          <ReactFlow
            connectionMode={ConnectionMode.Loose}
            key={`${to?.id ?? 'none'}:${from?.id ?? 'single'}:${flowKey}`}
            defaultNodes={flow.nodes}
            defaultEdges={flow.edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            deleteKeyCode={null}
            fitView
            fitViewOptions={{
              padding: { top: '48px', right: '24px', bottom: '24px', left: '24px' },
              maxZoom: 1,
            }}
            minZoom={0.2}
            maxZoom={2}
            className="octo-canvas"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={16}
              size={1}
              color="var(--canvas-dot)"
            />
            <Controls showInteractive={false} position="bottom-right" />
          </ReactFlow>
        )}
      </div>
    </section>
  )
}

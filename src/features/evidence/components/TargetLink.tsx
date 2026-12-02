import { useNavigate } from '@tanstack/react-router'

import { cn } from '@/shared/lib/utils'
import { useDisplayGraph, useGraphStore } from '@/stores/graph'

/**
 * The component a finding (or a cost line) points at. Selecting it in the graph store and opening
 * the canvas is the same navigation the inspector uses; the store survives the route change.
 */
export function TargetLink({
  arcId,
  componentId,
  className,
}: {
  arcId: string
  componentId: string | null
  className?: string
}) {
  const graph = useDisplayGraph()
  const navigate = useNavigate()
  const component = componentId ? graph?.components[componentId] : undefined

  if (!componentId) {
    return <span className="text-ink-3 text-xs">architecture</span>
  }
  return (
    <button
      type="button"
      title={`Open ${component?.name ?? componentId} on the canvas`}
      onClick={() => {
        useGraphStore.getState().select([componentId])
        void navigate({
          to: '/architectures/$architectureId',
          params: { architectureId: arcId },
          search: {},
        })
      }}
      className={cn(
        'text-ink hover:text-ink-2 max-w-full truncate text-left text-xs underline-offset-2 hover:underline',
        className,
      )}
    >
      {component?.name ?? componentId}
    </button>
  )
}

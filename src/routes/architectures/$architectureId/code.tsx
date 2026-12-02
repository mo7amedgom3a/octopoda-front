import { createFileRoute } from '@tanstack/react-router'

import { ArchitectureCanvas } from '@/features/architecture-canvas'
import { CodeView } from '@/features/dsl-editor'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/shared/ui/resizable'

/** `.octo` next to the canvas: two views of one graph (README §2.8). */
export const Route = createFileRoute('/architectures/$architectureId/code')({
  component: function CodeRoute() {
    const { architectureId } = Route.useParams()
    return (
      <ResizablePanelGroup orientation="horizontal" className="h-full">
        <ResizablePanel id="code" defaultSize="55%" minSize="30%">
          <CodeView arcId={architectureId} />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel id="canvas" defaultSize="45%" minSize="20%">
          <ArchitectureCanvas arcId={architectureId} preview />
        </ResizablePanel>
      </ResizablePanelGroup>
    )
  },
})

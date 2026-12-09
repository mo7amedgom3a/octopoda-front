import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'

import { ArchitectureCanvas } from '@/features/architecture-canvas'
import { CodeView } from '@/features/dsl-editor'
import { TerraformModuleView } from '@/features/versions'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/shared/ui/resizable'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

type Pane = 'canvas' | 'terraform'

/**
 * `.octo` next to what it produces (README §2.8): the canvas, or the live Terraform the graph
 * renders to. Saving the `.octo` updates both, so a change is visible as code the moment it lands.
 */
export const Route = createFileRoute('/architectures/$architectureId/code')({
  component: function CodeRoute() {
    const { architectureId } = Route.useParams()
    const [pane, setPane] = useState<Pane>('canvas')
    return (
      <ResizablePanelGroup orientation="horizontal" className="h-full">
        <ResizablePanel id="code" defaultSize="55%" minSize="30%">
          <CodeView arcId={architectureId} />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel id="canvas" defaultSize="45%" minSize="20%">
          <Tabs
            value={pane}
            onValueChange={(next) => setPane(next as Pane)}
            className="flex h-full min-h-0 flex-col gap-0"
          >
            <div className="border-border flex h-10 shrink-0 items-center border-b px-2">
              <TabsList aria-label="Preview">
                <TabsTrigger value="canvas" data-testid="code-pane-canvas">
                  Canvas
                </TabsTrigger>
                <TabsTrigger value="terraform" data-testid="code-pane-terraform">
                  Terraform
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="canvas" className="min-h-0 flex-1">
              <ArchitectureCanvas arcId={architectureId} preview />
            </TabsContent>
            <TabsContent value="terraform" className="flex min-h-0 flex-1 flex-col p-2">
              <TerraformModuleView
                architectureId={architectureId}
                source={{ kind: 'live' }}
                open={pane === 'terraform'}
                className="flex-1"
              />
            </TabsContent>
          </Tabs>
        </ResizablePanel>
      </ResizablePanelGroup>
    )
  },
})

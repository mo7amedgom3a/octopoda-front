import type { ReactNode } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'

import { ApiStatus } from './ApiStatus'
import { Sidebar } from './Sidebar'

/** Studio frame: sidebar | workspace (canvas / editor) | inspector. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center justify-between border-b px-4">
        <span className="font-semibold tracking-tight">Octopoda</span>
        <ApiStatus />
      </header>
      <Group orientation="horizontal" className="min-h-0 flex-1">
        <Panel id="sidebar" defaultSize="16" minSize="12" maxSize="28" className="bg-sidebar">
          <Sidebar />
        </Panel>
        <Separator className="bg-border w-px" />
        <Panel id="workspace" minSize="40">
          <main className="h-full overflow-auto">{children}</main>
        </Panel>
        <Separator className="bg-border w-px" />
        <Panel id="inspector" defaultSize="22" minSize="16" maxSize="36" collapsible>
          <aside className="text-muted-foreground h-full p-4 text-sm">Inspector</aside>
        </Panel>
      </Group>
    </div>
  )
}

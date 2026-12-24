import { useQueries, useQuery } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import {
  LayoutTemplate,
  Bot,
  Box,
  FileCode2,
  FolderKanban,
  GitPullRequest,
  LayoutGrid,
  Moon,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { toast } from 'sonner'

import { proposalsQuery } from '@/features/proposals'
import { templatesQuery } from '@/features/templates'
import { architecturesQuery, projectsQuery } from '@/features/workspace'
import { useStartScan, useVersions } from '@/features/evidence'
import { errorMessage } from '@/components/feedback'
import { usePermission } from '@/shared/auth/permissions'
import { sendCanvasCommand } from '@/shared/lib/canvas-commands'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/shared/ui/command'
import { useGraphStore } from '@/stores/graph'
import { useSession } from '@/stores/session.store'
import { useUiPrefs } from '@/stores/ui-prefs.store'

const MAX_PROJECTS = 25
const ARC_PATH = /^\/architectures\/([^/]+)/

/** ⌘K: jump to a project, architecture, component or proposal, or run an action (FE-16). */
export function CommandPalette() {
  const [open, setOpen] = useState(false)
  // Both, whatever the platform reports: ⌘K on a Mac, Ctrl+K elsewhere (and in emulated browsers).
  useHotkeys(['meta+k', 'ctrl+k'], () => setOpen((value) => !value), {
    preventDefault: true,
    enableOnFormTags: true,
    enableOnContentEditable: true,
  })

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-ink-3 hover:text-ink hover:bg-muted flex h-7 items-center gap-2 rounded-md border px-2 text-xs"
        data-testid="command-palette-open"
      >
        <Search className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Search</span>
        <kbd className="text-2xs bg-sunken rounded px-1 font-mono">⌘K</kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Command palette"
        description="Jump to a project, architecture, component or proposal, or run an action."
      >
        {open && <PaletteBody close={() => setOpen(false)} />}
      </CommandDialog>
    </>
  )
}

function PaletteBody({ close }: { close: () => void }) {
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const arcId = ARC_PATH.exec(pathname)?.[1] ?? null
  const org = useSession((s) => s.org)

  const projects = useQuery({ ...projectsQuery(org?.slug ?? ''), enabled: Boolean(org) })
  const live = (projects.data ?? []).filter((project) => !project.archivedAt).slice(0, MAX_PROJECTS)
  const architectures = useQueries({
    queries: live.map((project) => architecturesQuery(project.id)),
  })
  const templates = useQuery(templatesQuery())

  const run = (action: () => void) => {
    close()
    action()
  }

  return (
    <>
      <CommandInput placeholder="Search projects, architectures, components, actions…" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        {arcId && <ArchitectureGroups arcId={arcId} run={run} />}
        <CommandGroup heading="Architectures">
          {live.flatMap((project, index) =>
            (architectures[index]?.data ?? [])
              .filter((arc) => !arc.archivedAt)
              .map((arc) => (
                <CommandItem
                  key={arc.id}
                  value={`architecture ${arc.name} ${arc.slug} ${project.name} ${arc.id}`}
                  onSelect={() =>
                    run(
                      () =>
                        void navigate({
                          to: '/architectures/$architectureId',
                          params: { architectureId: arc.id },
                        }),
                    )
                  }
                >
                  <Workflow aria-hidden />
                  <span className="truncate">{arc.name}</span>
                  <span className="text-ink-4 truncate text-xs">
                    {project.name} · {arc.region}
                  </span>
                </CommandItem>
              )),
          )}
        </CommandGroup>
        <CommandGroup heading="Projects">
          {live.map((project) => (
            <CommandItem
              key={project.id}
              value={`project ${project.name} ${project.slug} ${project.id}`}
              onSelect={() =>
                run(
                  () =>
                    void navigate({
                      to: '/projects/$projectId',
                      params: { projectId: project.id },
                    }),
                )
              }
            >
              <FolderKanban aria-hidden />
              <span className="truncate">{project.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Templates">
          <CommandItem
            value="template gallery start from a template"
            onSelect={() => run(() => void navigate({ to: '/templates' }))}
          >
            <LayoutTemplate aria-hidden />
            <span>Start from a template…</span>
          </CommandItem>
          {(templates.data ?? []).map((t) => (
            <CommandItem
              key={t.slug}
              value={`template ${t.title} ${t.slug} ${t.category} ${t.tags.join(' ')}`}
              onSelect={() =>
                run(() => void navigate({ to: '/templates/$slug', params: { slug: t.slug } }))
              }
            >
              <LayoutTemplate aria-hidden />
              <span className="truncate">{t.title}</span>
              <span className="text-ink-4 truncate text-xs">{t.category}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <ThemeGroup run={run} />
      </CommandList>
    </>
  )
}

function ArchitectureGroups({ arcId, run }: { arcId: string; run: (action: () => void) => void }) {
  const navigate = useNavigate()
  const graph = useGraphStore((s) => (s.arcId === arcId ? s.committed : null))
  const proposals = useQuery(proposalsQuery(arcId))
  const versions = useVersions(arcId)
  const head = versions.data?.[0]?.id ?? null
  const scan = useStartScan(arcId, head)
  const canScan = usePermission('scan')
  const canEdit = usePermission('edit')
  const canAgent = usePermission('agent')
  const canExport = usePermission('export')

  const go = (to: string, search?: Record<string, string>) =>
    run(() => void navigate({ to, params: { architectureId: arcId }, search }))
  const onCanvas = (command: Parameters<typeof sendCanvasCommand>[0]) =>
    run(() => {
      sendCanvasCommand(command)
      void navigate({ to: '/architectures/$architectureId', params: { architectureId: arcId } })
    })
  const startScan = () =>
    run(() =>
      scan.mutate(undefined, {
        onSuccess: (started) => {
          toast.success('Scan started.')
          void navigate({
            to: '/architectures/$architectureId/evidence',
            params: { architectureId: arcId },
            search: { run: started.id },
          })
        },
        onError: (error) => toast.error(errorMessage(error)),
      }),
    )

  const components = Object.values(graph?.components ?? {})
  const open = (proposals.data ?? []).filter((proposal) => proposal.status === 'open')

  return (
    <>
      <CommandGroup heading="Actions">
        {canScan && head && (
          <CommandItem value="action run scan security" onSelect={startScan}>
            <ShieldCheck aria-hidden />
            Run a scan
          </CommandItem>
        )}
        {canAgent && (
          <CommandItem
            value="action ask agent chat"
            onSelect={() => go('/architectures/$architectureId/agent')}
          >
            <Bot aria-hidden />
            Ask the agent
          </CommandItem>
        )}
        <CommandItem
          value="action open octo code editor"
          onSelect={() => go('/architectures/$architectureId/code')}
        >
          <FileCode2 aria-hidden />
          Open .octo
        </CommandItem>
        {canExport && (
          <CommandItem
            value="action export terraform versions"
            onSelect={() => go('/architectures/$architectureId/versions')}
          >
            <Package aria-hidden />
            Export Terraform
          </CommandItem>
        )}
        {canEdit && (
          <CommandItem
            value="action tidy up layout canvas"
            onSelect={() => onCanvas({ type: 'tidy' })}
          >
            <LayoutGrid aria-hidden />
            Tidy up the layout
          </CommandItem>
        )}
        <CommandItem
          value="action sync health adapters"
          onSelect={() => go('/architectures/$architectureId/sync-health')}
        >
          <Sparkles aria-hidden />
          Sync health
        </CommandItem>
      </CommandGroup>
      {components.length > 0 && (
        <CommandGroup heading="Components">
          {components.map((component) => (
            <CommandItem
              key={component.id}
              value={`component ${component.name} ${component.handle} ${component.kind}`}
              onSelect={() => onCanvas({ type: 'focus', componentId: component.id })}
            >
              <Box aria-hidden />
              <span className="truncate">{component.name}</span>
              <span className="text-ink-4 truncate font-mono text-xs">{component.kind}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
      {open.length > 0 && (
        <CommandGroup heading="Open proposals">
          {open.map((proposal) => (
            <CommandItem
              key={proposal.id}
              value={`proposal ${proposal.title} ${proposal.id}`}
              onSelect={() => go('/architectures/$architectureId', { proposal: proposal.id })}
            >
              <GitPullRequest aria-hidden />
              <span className="truncate">{proposal.title}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
    </>
  )
}

function ThemeGroup({ run }: { run: (action: () => void) => void }) {
  const theme = useUiPrefs((s) => s.theme)
  const setTheme = useUiPrefs((s) => s.setTheme)
  return (
    <CommandGroup heading="Preferences">
      {(['light', 'dark', 'system'] as const).map((option) => (
        <CommandItem
          key={option}
          value={`theme ${option}`}
          onSelect={() => run(() => setTheme(option))}
        >
          <Moon aria-hidden />
          Theme: {option}
          {theme === option && <CommandShortcut>current</CommandShortcut>}
        </CommandItem>
      ))}
    </CommandGroup>
  )
}

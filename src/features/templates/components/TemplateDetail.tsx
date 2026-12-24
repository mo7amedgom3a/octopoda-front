import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, CircleAlert, LayoutTemplate } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'

import { BreakdownBar, SeverityBar, StatRow, StatTile } from '@/components/charts'
import { CodeBlock, CostValue, formatCents } from '@/components/data'
import { EmptyState, PageStates } from '@/components/feedback'
import { Page, PageSection } from '@/components/layout'
import { RoleGate, StatusBadge } from '@/components/status'
import type { TemplateDetailOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { MarkdownText } from '@/shared/ui/markdown'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import { templateQuery } from '../api/queries'
import {
  buildPreview,
  costLines,
  topFindings,
  unmapped,
  type PreviewComponent,
} from '../lib/preview'
import { CATEGORY_LABEL } from '../lib/categories'
import { SourceBadges, SourceRow } from './bits'
import { UseTemplateDialog } from './UseTemplateDialog'

/** One template: what it builds, what it costs, what the scan found, its Terraform and sources. */
export function TemplateDetail({ slug }: { slug: string }) {
  const template = useQuery(templateQuery(slug))
  return (
    <PageStates
      query={template}
      what="this template"
      loading={
        <Page title="Template">
          <div className="text-ink-3">Loading…</div>
        </Page>
      }
    >
      {(t) => <Detail t={t} />}
    </PageStates>
  )
}

function Detail({ t }: { t: TemplateDetailOut }) {
  const [using, setUsing] = useState(false)
  const preview = useMemo(() => buildPreview(t.ops), [t.ops])
  const findings = topFindings(t.evidence)
  const missing = unmapped(t.evidence)
  const files = Object.keys(t.files).sort()
  const findingTotal = Object.values(t.findings).reduce((sum, n) => sum + n, 0)

  return (
    <Page
      title={t.title}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{CATEGORY_LABEL[t.category]}</Badge>
          <span className="font-mono text-xs">v{t.version}</span>
          <SourceBadges sources={t.sources} />
        </span>
      }
      actions={
        <>
          <Button variant="ghost" asChild>
            <Link to="/templates">
              <ArrowLeft /> All templates
            </Link>
          </Button>
          <RoleGate action="manage-project">
            <Button onClick={() => setUsing(true)}>
              <LayoutTemplate /> Use template
            </Button>
          </RoleGate>
        </>
      }
    >
      <p className="text-ink-2 mb-6 max-w-3xl">{t.summary}</p>
      <StatRow>
        <StatTile
          label="Components"
          value={t.componentCount}
          hint={`${preview.edges.length} connections`}
        />
        <StatTile
          label="Estimated cost"
          value={t.monthlyCents != null ? <CostValue cents={t.monthlyCents} short /> : '—'}
          hint={`On-demand, ${t.regionDefault}`}
        />
        <StatTile
          label="Open findings"
          value={findingTotal}
          hint={findings.length ? 'From the scan at build time' : 'Scan not recorded'}
        />
        <StatTile
          label="Import coverage"
          value={t.coverage != null ? `${Math.round(t.coverage * 100)}%` : '—'}
          hint={
            missing.length ? `${missing.length} resources not modelled` : 'Every resource modelled'
          }
        />
      </StatRow>

      <Tabs defaultValue="overview" className="mt-8">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="components">Components</TabsTrigger>
          <TabsTrigger value="cost">Cost</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="terraform" disabled={!files.length}>
            Terraform
          </TabsTrigger>
          <TabsTrigger value="sources">Sources</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-4">
          {t.description && <MarkdownText text={t.description} className="max-w-3xl" />}
          {t.useCases.length > 0 && (
            <PageSection title="Good for">
              <ul className="text-ink-2 list-disc space-y-1 pl-5">
                {t.useCases.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </PageSection>
          )}
          {Object.keys(t.wellArchitected).length > 0 && (
            <PageSection title="Well-Architected notes">
              <dl className="divide-y rounded-lg border">
                {Object.entries(t.wellArchitected).map(([pillar, note]) => (
                  <div key={pillar} className="grid gap-1 p-3 sm:grid-cols-[180px_1fr]">
                    <dt className="font-medium capitalize">{pillar.replace(/[-_]/g, ' ')}</dt>
                    <dd className="text-ink-2">{note}</dd>
                  </div>
                ))}
              </dl>
            </PageSection>
          )}
        </TabsContent>

        <TabsContent value="components" className="pt-4">
          {preview.count === 0 ? (
            <EmptyState
              icon={LayoutTemplate}
              title="Not built yet"
              description="The curator hasn't run this template through the import yet."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <ul className="bg-surface rounded-lg border p-3 text-sm" aria-label="Components">
                {preview.roots.map((c) => (
                  <TreeNode key={c.tempId} node={c} />
                ))}
              </ul>
              <div className="space-y-6">
                <Panel title={`Connections (${preview.edges.length})`}>
                  {preview.edges.length ? (
                    <ul className="space-y-1 font-mono text-xs">
                      {preview.edges.map((e, i) => (
                        <li key={i} className="text-ink-2">
                          {e.from} <span className="text-ink-4">→</span> {e.to}
                          {e.intent && <span className="text-ink-4"> ({e.intent})</span>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-ink-3 text-xs">None.</p>
                  )}
                </Panel>
                {missing.length > 0 && (
                  <Panel
                    title={
                      <span className="flex items-center gap-1.5">
                        <CircleAlert className="text-ink-3 size-3.5" aria-hidden />
                        Not modelled ({missing.length})
                      </span>
                    }
                  >
                    <p className="text-ink-3 mb-2 text-xs">
                      These resources are in the reference code but have no catalog kind yet, so the
                      proposal leaves them out. Add them by hand if you need them.
                    </p>
                    <ul className="space-y-1 font-mono text-xs">
                      {missing.map((m) => (
                        <li key={m} className="text-ink-2 truncate" title={m}>
                          {m}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="cost" className="pt-4">
          <BreakdownBar
            items={costLines(t.evidence).map((l) => ({
              key: l.handle,
              label: l.handle,
              value: l.cents,
            }))}
            format={(cents) => formatCents(cents)}
            limit={12}
            empty="No estimate recorded for this template."
          />
          <p className="text-ink-3 mt-4 text-xs">
            Estimated at build time in <span className="font-mono">{t.regionDefault}</span> with
            on-demand prices. Your architecture gets its own estimate once you accept the proposal.
          </p>
        </TabsContent>

        <TabsContent value="security" className="pt-4">
          {findingTotal > 0 && <SeverityBar counts={t.findings} className="mb-6" />}
          {findings.length ? (
            <ul className="divide-y rounded-lg border">
              {findings.map((f) => (
                <li key={`${f.ruleId}-${f.component ?? ''}`} className="flex items-start gap-3 p-3">
                  <StatusBadge kind="severity" value={f.severity} />
                  <div className="min-w-0">
                    <p>{f.title}</p>
                    <p className="text-ink-3 font-mono text-xs">
                      {f.ruleId}
                      {f.tool ? ` · ${f.tool}` : ''}
                      {f.component ? ` · ${f.component}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3">No scan findings recorded for this template.</p>
          )}
          <p className="text-ink-3 mt-4 text-xs">
            Findings from the reference code as published. Scan your architecture after accepting to
            see its own, then fix or waive them there.
          </p>
        </TabsContent>

        <TabsContent value="terraform" className="pt-4">
          {files.length > 0 && <FilesView files={t.files} names={files} />}
        </TabsContent>

        <TabsContent value="sources" className="pt-4">
          <ul className="divide-y">
            {t.sources.map((s) => (
              <SourceRow key={s.url} source={s} />
            ))}
          </ul>
          <p className="text-ink-3 mt-4 text-xs">
            Code comes from the pinned commit under its own license. Articles are linked and
            summarised in our words, never copied.
          </p>
        </TabsContent>
      </Tabs>

      <UseTemplateDialog template={t} open={using} onOpenChange={setUsing} />
    </Page>
  )
}

function Panel({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-ink-2 mb-2 text-sm font-medium">{title}</h3>
      {children}
    </section>
  )
}

function TreeNode({ node }: { node: PreviewComponent }) {
  return (
    <li className="py-0.5">
      <span className="flex items-baseline gap-2">
        <span className="truncate">{node.name}</span>
        <span className="text-ink-4 font-mono text-xs">{node.kind}</span>
      </span>
      {node.children.length > 0 && (
        <ul className="border-border ml-2 border-l pl-3">
          {node.children.map((c) => (
            <TreeNode key={c.tempId} node={c} />
          ))}
        </ul>
      )}
    </li>
  )
}

/** The exported Terraform, read-only: a file list on the left, the file on the right. */
function FilesView({ files, names }: { files: Record<string, string>; names: string[] }) {
  const [active, setActive] = useState(names[0]!)
  return (
    <div className="grid gap-4 md:grid-cols-[220px_1fr]">
      <ul className="space-y-0.5" aria-label="Files">
        {names.map((n) => (
          <li key={n}>
            <button
              type="button"
              onClick={() => setActive(n)}
              aria-current={n === active}
              className={cn(
                'hover:bg-muted w-full truncate rounded px-2 py-1 text-left font-mono text-xs',
                n === active ? 'bg-muted text-ink' : 'text-ink-3',
              )}
            >
              {n}
            </button>
          </li>
        ))}
      </ul>
      <CodeBlock code={files[active] ?? ''} maxHeight={560} />
    </div>
  )
}

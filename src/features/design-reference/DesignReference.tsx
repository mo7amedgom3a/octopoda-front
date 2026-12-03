import { Inbox, Plus } from 'lucide-react'

import {
  BreakdownBar,
  ChartFrame,
  CostTrendChart,
  DonutChart,
  SeverityBar,
  StatRow,
  StatTile,
} from '@/components/charts'
import {
  CodeBlock,
  CostDelta,
  CostValue,
  formatCents,
  IdChip,
  KindIcon,
  RelativeTime,
} from '@/components/data'
import { ConflictBanner, EmptyState, ErrorState, JobProgress } from '@/components/feedback'
import { DiffChip, ProvenanceTag, StatusBadge, VerdictPill } from '@/components/status'
import { ApiError } from '@/shared/api/errors'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

/** Fixed at module load so render stays pure. */
const FIVE_MIN_AGO = new Date(Date.now() - 5 * 60_000)

const TREND = [
  { seq: 1, cents: 120000 },
  { seq: 2, cents: 134000 },
  { seq: 3, cents: null },
  { seq: 4, cents: 151000 },
  { seq: 5, cents: 148000 },
  { seq: 6, cents: 184200, label: 'add cache' },
]
const CATEGORIES = [
  { key: 'compute', label: 'Compute', value: 82000 },
  { key: 'data', label: 'Data', value: 54000 },
  { key: 'network', label: 'Network', value: 26000 },
  { key: 'messaging', label: 'Messaging', value: 12000 },
  { key: 'observability', label: 'Observability', value: 6400 },
  { key: 'security', label: 'Security', value: 2100 },
  { key: 'generic', label: 'Generic', value: 900 },
]

const NEUTRALS = [
  'canvas',
  'surface',
  'sunken',
  'muted',
  'border',
  'border-strong',
  'ink',
  'ink-2',
  'ink-3',
  'ink-4',
  'highlight',
]
const GROUPS: [string, string[]][] = [
  ['Diff', ['diff-added', 'diff-changed', 'diff-removed']],
  ['Severity', ['sev-critical', 'sev-high', 'sev-medium', 'sev-low', 'sev-info']],
  ['Sync', ['sync-healthy', 'sync-degraded', 'sync-stale', 'sync-error', 'sync-idle']],
  [
    'Provenance',
    ['src-canvas', 'src-dsl', 'src-agent', 'src-mcp', 'src-import', 'src-restore', 'src-fix'],
  ],
  [
    'Category',
    [
      'cat-compute',
      'cat-network',
      'cat-data',
      'cat-messaging',
      'cat-security',
      'cat-observability',
      'cat-generic',
    ],
  ],
]
const TYPE = [
  ['2xs', '11 / 16 badges'],
  ['xs', '12 / 16 metadata'],
  ['sm', '13 / 20 studio default'],
  ['base', '14 / 22 page default'],
  ['md', '16 / 24 section title'],
  ['lg', '20 / 28 page title'],
  ['xl', '28 / 34 empty-state headline'],
] as const
const TYPE_CLASS: Record<string, string> = {
  '2xs': 'text-2xs',
  xs: 'text-xs',
  sm: 'text-sm',
  base: 'text-base',
  md: 'text-md',
  lg: 'text-lg',
  xl: 'text-xl',
}

function Swatch({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="size-6 shrink-0 rounded-sm border"
        style={{ background: `var(--${name})` }}
      />
      <span className="text-2xs text-ink-3 font-mono">{name}</span>
    </div>
  )
}

function Pair({ name }: { name: string }) {
  const hasPair = !name.startsWith('sync') && !name.startsWith('src') && !name.startsWith('cat')
  return (
    <div className="flex items-center gap-2">
      <span className="size-4 shrink-0 rounded-full" style={{ background: `var(--${name})` }} />
      {hasPair ? (
        <span
          className="text-2xs rounded-sm px-1.5 py-0.5 font-mono"
          style={{ background: `var(--${name}-bg)`, color: `var(--${name}-fg)` }}
        >
          {name}
        </span>
      ) : (
        <span className="text-2xs text-ink-3 font-mono">{name}</span>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-2xs text-ink-3 font-medium tracking-[0.3px] uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Sheet({ dark }: { dark?: boolean }) {
  return (
    <div className={cn(dark && 'dark', 'bg-background text-foreground min-w-0 flex-1 p-6')}>
      <div className="space-y-8">
        <h1 className="text-lg font-semibold">{dark ? 'Dark' : 'Light'}</h1>

        <Section title="Neutrals">
          <div className="grid grid-cols-2 gap-2">
            {NEUTRALS.map((n) => (
              <Swatch key={n} name={n} />
            ))}
          </div>
        </Section>

        {GROUPS.map(([title, names]) => (
          <Section key={title} title={title}>
            <div className="flex flex-wrap gap-3">
              {names.map((n) => (
                <Pair key={n} name={n} />
              ))}
            </div>
          </Section>
        ))}

        <Section title="Type">
          <div className="space-y-1">
            {TYPE.map(([k, d]) => (
              <p key={k} className={TYPE_CLASS[k]}>
                {k} <span className="text-ink-3">· {d}</span>
              </p>
            ))}
            <p className="font-mono text-sm">arc_01HZX4 · aws_lambda_function.orders</p>
          </div>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-2">
            <Button>Accept proposal</Button>
            <Button variant="outline">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Delete</Button>
            <Button size="sm">
              <Plus /> Studio sm
            </Button>
            <Button size="xs" variant="outline">
              xs
            </Button>
            <Button disabled>Disabled</Button>
          </div>
        </Section>

        <Section title="Inputs">
          <div className="flex items-center gap-3">
            <Input placeholder="Search kinds…" className="max-w-56" />
            <Switch defaultChecked />
          </div>
          <Tabs defaultValue="record">
            <TabsList>
              <TabsTrigger value="record">Record</TabsTrigger>
              <TabsTrigger value="agent">Agent</TabsTrigger>
              <TabsTrigger value="proposals">Proposals</TabsTrigger>
            </TabsList>
            <TabsContent value="record" className="text-ink-3 text-sm">
              Tab content
            </TabsContent>
          </Tabs>
        </Section>

        <Section title="Status">
          <div className="flex flex-wrap gap-2">
            {['critical', 'high', 'medium', 'low', 'info'].map((s) => (
              <StatusBadge key={s} kind="severity" value={s} count={3} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {['healthy', 'degraded', 'stale', 'error', 'idle'].map((s) => (
              <StatusBadge key={s} kind="sync" value={s} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <DiffChip added={3} changed={1} removed={0} />
            <VerdictPill verdict="pass" />
            <VerdictPill verdict="warn" />
            <VerdictPill verdict="fail" />
            <Badge>neutral</Badge>
            <Badge variant="outline">outline</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {['canvas', 'dsl', 'agent', 'mcp', 'import', 'restore', 'fix'].map((s) => (
              <ProvenanceTag key={s} source={s} />
            ))}
          </div>
        </Section>

        <Section title="Data">
          <div className="flex flex-wrap items-center gap-3">
            <IdChip value="arc_01HZX4M2Q8R7Y6T5V4W3" />
            <CostValue cents={18420} />
            <CostDelta cents={1240} />
            <CostDelta cents={-830} />
            <RelativeTime value={FIVE_MIN_AGO} className="text-ink-3 text-xs" />
          </div>
          <div className="flex gap-3">
            {[
              'compute',
              'network',
              'data',
              'messaging',
              'security',
              'observability',
              'generic',
            ].map((c) => (
              <KindIcon key={c} category={c} label={c} />
            ))}
          </div>
          <CodeBlock code={'sqs orders-dlq message_retention_seconds=1209600'} />
        </Section>

        <Section title="Charts">
          <StatRow>
            <StatTile
              label="Monthly cost"
              value={<CostValue cents={1842000} short />}
              delta={<CostDelta cents={1240} />}
              hint="12 architectures"
            />
            <StatTile label="Architectures" value="12" hint="3 projects" />
            <StatTile label="Open proposals" value="4" />
            <StatTile label="Critical + high" value="7" hint="across 5 architectures" />
          </StatRow>
          <div className="grid gap-3 lg:grid-cols-2">
            <ChartFrame title="Cost by version" caption="Saved estimate of each version">
              <CostTrendChart points={TREND} />
            </ChartFrame>
            <ChartFrame title="Cost by category">
              <DonutChart items={CATEGORIES} format={(v) => formatCents(v)} centerLabel="$1.8k" />
            </ChartFrame>
            <ChartFrame title="Cost by project">
              <BreakdownBar items={CATEGORIES} format={(v) => formatCents(v)} />
            </ChartFrame>
            <ChartFrame title="Findings">
              <SeverityBar counts={{ critical: 2, high: 5, medium: 11, low: 8, info: 3 }} />
            </ChartFrame>
          </div>
        </Section>

        <Section title="Canvas node">
          <div className="rounded-container border-container-border bg-container border border-dashed p-4">
            <p className="text-2xs text-ink-3 mb-2">vpc · main</p>
            <div className="rounded-node border-node-border bg-node shadow-1 flex w-56 items-center gap-2 border p-2">
              <KindIcon category="compute" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">orders-handler</p>
                <p className="text-2xs text-ink-3 font-mono">aws_lambda_function</p>
              </div>
            </div>
          </div>
        </Section>

        <Section title="Feedback">
          <JobProgress
            label="Scan"
            status="running"
            steps={[
              { name: 'Plan', status: 'passed' },
              { name: 'checkov', status: 'running' },
              { name: 'tfsec', status: 'pending' },
            ]}
            log={['$ terraform plan', 'Plan: 3 to add']}
          />
          <ConflictBanner
            paths={['config.memory_size']}
            onKeepMine={() => {}}
            onTakeTheirs={() => {}}
          />
          <ErrorState
            compact
            error={
              new ApiError({
                status: 409,
                code: 'OCTO_WH_409_CONFLICT',
                message: 'The graph moved.',
                details: { fix: { hint: 'Refresh and re-apply.' } },
              })
            }
            onRetry={() => {}}
          />
          <div className="bg-surface rounded-lg border">
            <EmptyState
              icon={Inbox}
              title="No findings yet"
              description="Run a scan to check this version."
              action={<Button>Run scan</Button>}
            />
          </div>
        </Section>
      </div>
    </div>
  )
}

/** Dev-only reference: every token and component in both themes (README §8). */
export function DesignReference() {
  return (
    <div className="flex min-h-full divide-x">
      <Sheet />
      <Sheet dark />
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { LayoutTemplate, Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'

import { SeverityBar } from '@/components/charts'
import { CostValue } from '@/components/data'
import { EmptyState, PageStates } from '@/components/feedback'
import { Page } from '@/components/layout'
import type { TemplateCategory, TemplateSummaryOut } from '@/shared/api/sdk'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import { templatesQuery } from '../api/queries'
import { CATEGORIES, CATEGORY_LABEL } from '../lib/categories'
import { SourceBadges } from './bits'

/** The curated gallery: proven AWS patterns, each built from pinned open-source Terraform. */
export function TemplatesGallery() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<TemplateCategory | undefined>()
  const query = useDeferredValue(q.trim())
  const templates = useQuery(templatesQuery({ q: query, category }))

  return (
    <Page
      title="Templates"
      description="Proven AWS architectures, built from open-source reference Terraform and checked for cost and security. Using one opens a proposal you review before anything changes."
      toolbar={
        <>
          <div className="relative w-full max-w-xs">
            <Search
              className="text-ink-4 pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
              aria-hidden
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search patterns, e.g. highly available EKS"
              aria-label="Search templates"
              className="pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Category">
            <CategoryChip active={!category} onClick={() => setCategory(undefined)}>
              All
            </CategoryChip>
            {CATEGORIES.map((c) => (
              <CategoryChip key={c} active={category === c} onClick={() => setCategory(c)}>
                {CATEGORY_LABEL[c]}
              </CategoryChip>
            ))}
          </div>
        </>
      }
    >
      <PageStates
        query={templates}
        isEmpty={(rows) => rows.length === 0}
        empty={
          <EmptyState
            icon={LayoutTemplate}
            title={query || category ? 'No template matches' : 'No templates published yet'}
            description={
              query || category
                ? 'Try another word or category.'
                : 'Templates appear here once the team publishes them.'
            }
          />
        }
      >
        {(rows) => (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((t) => (
              <TemplateCard key={t.slug} template={t} />
            ))}
          </ul>
        )}
      </PageStates>
    </Page>
  )
}

function CategoryChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: string
}) {
  return (
    <Button
      size="sm"
      variant={active ? 'secondary' : 'ghost'}
      aria-pressed={active}
      onClick={onClick}
      className={cn(!active && 'text-ink-3')}
    >
      {children}
    </Button>
  )
}

function TemplateCard({ template: t }: { template: TemplateSummaryOut }) {
  const findings = Object.values(t.findings).reduce((sum, n) => sum + n, 0)
  return (
    <li>
      <Link
        to="/templates/$slug"
        params={{ slug: t.slug }}
        className="bg-surface hover:border-ink-4 focus-visible:ring-ring flex h-full flex-col gap-3 rounded-lg border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-medium">{t.title}</h2>
          <Badge variant="secondary">{CATEGORY_LABEL[t.category]}</Badge>
        </div>
        <p className="text-ink-3 line-clamp-3 text-sm">{t.summary}</p>
        <div className="mt-auto space-y-3">
          <div className="text-ink-3 flex items-center justify-between text-sm">
            <span>
              {t.componentCount} components · <span className="font-mono">{t.regionDefault}</span>
            </span>
            {t.monthlyCents != null && <CostValue cents={t.monthlyCents} className="text-ink" />}
          </div>
          {findings > 0 ? (
            <SeverityBar counts={t.findings} legend={false} />
          ) : (
            <p className="text-ink-4 text-xs">No open findings at build time</p>
          )}
          <SourceBadges sources={t.sources} />
        </div>
      </Link>
    </li>
  )
}

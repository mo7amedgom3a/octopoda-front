import { BookOpen, ExternalLink, FileCode2, LibraryBig, Shapes } from 'lucide-react'

import type { TemplateSourceOut } from '@/shared/api/sdk'
import { Badge } from '@/shared/ui/badge'

const SOURCE_ICON = {
  repo: FileCode2,
  blog: BookOpen,
  doc: LibraryBig,
  diagram: Shapes,
  pattern: Shapes,
} as const

const SOURCE_LABEL = {
  repo: 'Code',
  blog: 'Blog',
  doc: 'Docs',
  diagram: 'Diagram',
  pattern: 'Pattern',
} as const

/** One badge per kind of source (Code · Apache-2.0, Blog ×2, Docs), so provenance shows at a glance. */
export function SourceBadges({ sources }: { sources: TemplateSourceOut[] }) {
  const repo = sources.find((s) => s.kind === 'repo')
  const counts = new Map<TemplateSourceOut['kind'], number>()
  for (const s of sources) if (s.kind !== 'repo') counts.set(s.kind, (counts.get(s.kind) ?? 0) + 1)
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {repo && (
        <Badge variant="outline" title={repo.repo ?? repo.url}>
          <FileCode2 aria-hidden /> Code{repo.license ? ` · ${repo.license}` : ''}
        </Badge>
      )}
      {[...counts].map(([kind, count]) => {
        const Icon = SOURCE_ICON[kind]
        return (
          <Badge key={kind} variant="secondary">
            <Icon aria-hidden /> {SOURCE_LABEL[kind]}
            {count > 1 ? ` ×${count}` : ''}
          </Badge>
        )
      })}
    </span>
  )
}

/** A cited source: title links out, repo sources show the pinned path and commit. */
export function SourceRow({ source }: { source: TemplateSourceOut }) {
  const Icon = SOURCE_ICON[source.kind]
  return (
    <li className="flex items-start gap-3 py-3">
      <Icon className="text-ink-3 mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-0.5">
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer noopener"
          className="hover:text-accent inline-flex items-center gap-1 font-medium"
        >
          {source.title}
          <ExternalLink className="size-3" aria-hidden />
        </a>
        {source.kind === 'repo' && (
          <p className="text-ink-3 font-mono text-xs">
            {source.repo}
            {source.path ? `/${source.path}` : ''}
            {source.commitSha ? ` @ ${source.commitSha.slice(0, 7)}` : ''}
            {source.license ? ` · ${source.license}` : ''}
          </p>
        )}
        {source.summary && <p className="text-ink-3 text-sm">{source.summary}</p>}
      </div>
    </li>
  )
}

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { History } from 'lucide-react'

import { abs, RelativeTime } from '@/components/data'
import { EmptyState, ErrorState, ForbiddenState, ListSkeleton } from '@/components/feedback'
import { Page } from '@/components/layout'
import { projectsQuery } from '@/features/workspace'
import { usePermission } from '@/shared/auth/permissions'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { useSession } from '@/stores/session.store'

import { auditQuery, type AuditFilters } from '../api/queries'
import { actionLabel } from '../lib/present'

const ALL = '__all'

/** The org audit log (owners and admins). Filters live in the URL. */
export function ActivityScreen({
  filters,
  onFilters,
}: {
  filters: AuditFilters
  onFilters: (next: AuditFilters) => void
}) {
  const org = useSession((s) => s.org?.slug ?? '')
  const allowed = usePermission('audit')
  const projects = useQuery({ ...projectsQuery(org), enabled: Boolean(org) && allowed })
  const log = useInfiniteQuery({ ...auditQuery(org, filters), enabled: Boolean(org) && allowed })
  const events = log.data?.pages.flatMap((p) => p.data) ?? []
  const projectName = new Map(projects.data?.map((p) => [p.id, p.name]))

  if (!allowed) {
    return (
      <Page title="Activity">
        <ForbiddenState />
      </Page>
    )
  }

  return (
    <Page
      title="Activity"
      description="Who changed what, across the organization."
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={filters.projectId ?? ALL}
            onValueChange={(v) => onFilters({ ...filters, projectId: v === ALL ? undefined : v })}
          >
            <SelectTrigger size="sm" aria-label="Project" className="min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All projects</SelectItem>
              {projects.data?.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="Action"
            placeholder="Action, e.g. proposal.accept"
            defaultValue={filters.action}
            className="h-8 w-56"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const v = e.currentTarget.value.trim()
                onFilters({ ...filters, action: v || undefined })
              }
            }}
          />
          {(filters.projectId || filters.action || filters.actor) && (
            <Button variant="ghost" size="sm" onClick={() => onFilters({})}>
              Clear
            </Button>
          )}
        </div>
      }
    >
      {log.isError ? (
        <ErrorState error={log.error} onRetry={() => void log.refetch()} />
      ) : log.isPending ? (
        <ListSkeleton rows={10} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity"
          description="Nothing matches these filters."
          className="rounded-lg border border-dashed py-16"
        />
      ) : (
        <>
          <ul className="bg-surface divide-y rounded-lg border">
            {events.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <span className="font-medium">{e.actor.name ?? e.actor.id}</span>{' '}
                    <span className="text-ink-2">{actionLabel(e.action).toLowerCase()}</span>
                    {e.outcome && e.outcome !== 'success' && (
                      <span className="text-diff-removed-fg"> · {e.outcome}</span>
                    )}
                  </span>
                  <span className="text-2xs text-ink-3 block truncate">
                    <span className="font-mono">{e.subjectId}</span>
                    {e.projectId && <> · {projectName.get(e.projectId) ?? e.projectId}</>}
                    {e.architectureId && (
                      <>
                        {' · '}
                        <Link
                          to="/architectures/$architectureId/overview"
                          params={{ architectureId: e.architectureId }}
                          className="hover:underline"
                        >
                          architecture
                        </Link>
                      </>
                    )}
                  </span>
                </span>
                <span
                  className="text-2xs text-ink-3 shrink-0"
                  title={abs.format(new Date(e.occurredAt))}
                >
                  <RelativeTime value={e.occurredAt} />
                </span>
              </li>
            ))}
          </ul>
          {log.hasNextPage && (
            <div className="mt-3 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void log.fetchNextPage()}
                disabled={log.isFetchingNextPage}
              >
                {log.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </>
      )}
    </Page>
  )
}

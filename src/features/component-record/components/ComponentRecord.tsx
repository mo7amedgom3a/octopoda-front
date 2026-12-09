import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'

import { ConfirmDialog, ErrorState, ForbiddenState, ListSkeleton } from '@/components/feedback'
import { ComponentCostSection } from '@/features/cost-explorer'
import { submitUiActions } from '@/services/changeset.service'
import { catalogQuery } from '@/shared/api/catalog'
import { isApiError } from '@/shared/api/errors'
import { usePermission } from '@/shared/auth/permissions'
import { Button } from '@/shared/ui/button'
import { useGraphStore } from '@/stores/graph'

import { componentRecordQuery } from '../api/queries'
import { ConfigForm } from './ConfigForm'
import { ConnectionsSection } from './ConnectionsSection'
import { HistorySection } from './HistorySection'
import { LocationField } from './LocationField'
import { RecordHeader } from './RecordHeader'
import { RelatedSection } from './RelatedSection'
import { Section } from './Section'

/**
 * The inspector for one component (FE-05): identity, location, settings with per-field provenance,
 * connections, related components, history and delete. Used in the studio panel and the deep link.
 */
export function ComponentRecord({
  arcId,
  componentId,
  archived,
}: {
  arcId: string
  componentId: string
  archived?: boolean
}) {
  const record = useQuery(componentRecordQuery(arcId, componentId))
  const catalog = useQuery(catalogQuery())
  const canEdit = usePermission('edit')
  const select = useGraphStore((s) => s.select)
  const [confirming, setConfirming] = useState(false)

  if (record.error) {
    if (isApiError(record.error) && record.error.isForbidden)
      return <ForbiddenState what="this component" />
    return (
      <ErrorState
        compact
        error={record.error}
        onRetry={() => void record.refetch()}
        className="m-3"
      />
    )
  }
  if (!record.data) {
    return (
      <div className="p-3">
        <ListSkeleton rows={5} />
      </div>
    )
  }
  const r = record.data
  const c = r.component
  const readOnly = !canEdit
    ? 'Needs the engineer role'
    : archived
      ? 'This architecture is archived'
      : c.owner
        ? `Managed by ${c.owner.handle}`
        : !r.actions.canEdit
          ? 'This component is locked'
          : undefined

  return (
    <div className="flex min-h-full flex-col text-sm" data-testid="component-record">
      <RecordHeader arcId={arcId} record={r} category={catalog.data?.get(c.kind)?.category} />
      <LocationField record={r} readOnly={readOnly} />
      <ConfigForm record={r} readOnly={readOnly} />
      <ComponentCostSection
        arcId={arcId}
        componentId={c.id}
        readOnly={Boolean(readOnly)}
        wrap={(content, actions) => (
          <Section title="Cost" actions={actions}>
            {content}
          </Section>
        )}
      />
      <ConnectionsSection record={r} readOnly={readOnly} />
      <RelatedSection record={r} />
      <HistorySection record={r} />
      {!readOnly && r.actions.removable && (
        <Section title="Danger zone">
          <Button variant="destructive" size="sm" onClick={() => setConfirming(true)}>
            <Trash2 /> Delete {c.name}
          </Button>
        </Section>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${c.name}?`}
        description="Its connections will be deleted too. The change is recorded in the history."
        confirmLabel={`Delete ${c.name}`}
        onConfirm={() => {
          select([])
          void submitUiActions([{ type: 'remove', componentId: c.id, withChildren: false }], {
            label: 'Delete',
          })
        }}
      />
    </div>
  )
}

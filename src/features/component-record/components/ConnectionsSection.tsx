import { ArrowLeft, ArrowRight, Unlink } from 'lucide-react'

import { intentLabel } from '@/canvas/rules'
import { submitUiActions } from '@/services/changeset.service'
import { Button } from '@/shared/ui/button'
import { useDisplayGraph, useGraphStore } from '@/stores/graph'

import type { ComponentRecord } from '../api/schema'
import { Section } from './Section'

/** Inbound and outbound connections. Click a peer to select it on the canvas. */
export function ConnectionsSection({
  record,
  readOnly,
}: {
  record: ComponentRecord
  readOnly?: string
}) {
  const graph = useDisplayGraph()
  const select = useGraphStore((s) => s.select)
  const rows = [
    ...record.connections.inbound.map((c) => ({ ...c, dir: 'in' as const })),
    ...record.connections.outbound.map((c) => ({ ...c, dir: 'out' as const })),
  ]
  const targets = record.actions.connectTargets.length
  return (
    <Section title={`Connections${rows.length ? ` (${rows.length})` : ''}`}>
      {rows.length === 0 ? (
        <p className="text-ink-3 text-xs">
          {targets > 0
            ? 'Not connected. Drag from its handle on the canvas to connect it.'
            : 'This kind has no connections.'}
        </p>
      ) : (
        <ul className="space-y-0.5">
          {rows.map((r) => (
            <li
              key={r.id}
              className="group hover:bg-muted flex items-center gap-2 rounded-sm px-1 py-1"
            >
              {r.dir === 'in' ? (
                <ArrowLeft className="text-ink-4 size-3.5 shrink-0" aria-label="from" />
              ) : (
                <ArrowRight className="text-ink-4 size-3.5 shrink-0" aria-label="to" />
              )}
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left text-sm"
                onClick={() => select([r.peerId])}
              >
                {graph?.components[r.peerId]?.name ?? r.peerHandle}
              </button>
              <span className="text-2xs text-ink-3 shrink-0 font-mono">
                {intentLabel(r.intent)}
              </span>
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={`Disconnect ${r.peerHandle}`}
                  onClick={() =>
                    void submitUiActions([{ type: 'disconnect', connectionId: r.id }], {
                      label: 'Disconnect',
                    })
                  }
                >
                  <Unlink />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

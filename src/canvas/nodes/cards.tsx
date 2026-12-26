/**
 * The look of canvas nodes, with no store, API or editing attached. The interactive nodes
 * (`ResourceNode`, `ContainerNode`) wrap these; read-only renderers (the landing page, static
 * previews) use them directly through `staticNodeTypes`.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'

import { KindIcon, formatCents } from '@/components/data'
import { SEVERITY, type SeverityLevel } from '@/components/status/styles'
import { cn } from '@/shared/lib/utils'

import { fillOf, strokeOf } from '../drawing/tones'
import type { CanvasNodeData, NodeBadge } from '../model'
import { DIFF_FRAME } from './diff-styles'
import { DiffMark } from './DiffMark'

/** Findings + cost on a node (FE-08). Color is semantic: the worst open severity, and a price. */
function NodeBadges({ badges, dense }: { badges: NodeBadge; dense?: boolean }) {
  const style = badges.severity ? SEVERITY[badges.severity as SeverityLevel] : null
  const Icon = style?.icon
  return (
    <span className={cn('flex shrink-0 items-end gap-1', dense ? 'flex-row' : 'flex-col')}>
      {style && Icon && badges.findings > 0 && (
        <span
          data-testid="node-findings"
          title={`${badges.findings} open finding${badges.findings === 1 ? '' : 's'} · worst ${style.label}`}
          className={cn(
            'text-2xs tabular inline-flex h-4 items-center gap-1 rounded-full px-1.5 font-medium',
            style.chip,
          )}
        >
          <Icon className="size-2.5" aria-hidden />
          {badges.findings}
        </span>
      )}
      {badges.costCents != null && (
        <span
          data-testid="node-cost"
          title={`Estimated ${formatCents(badges.costCents)}/mo`}
          className="text-2xs text-ink-3 tabular"
        >
          {formatCents(badges.costCents)}
        </span>
      )}
    </span>
  )
}

/** The colour someone gave a component; a selection ring or a proposal's mark stays on top. */
const toned = ({ tone }: CanvasNodeData, selected: boolean | undefined, container = false) =>
  tone && tone !== 'none'
    ? {
        ...(selected ? {} : { borderColor: strokeOf(tone) }),
        backgroundColor: container
          ? `color-mix(in oklab, ${strokeOf(tone)} 6%, transparent)`
          : fillOf(tone),
      }
    : undefined

type CardProps = {
  data: CanvasNodeData
  selected?: boolean
  /** Replaces the plain name (the studio passes an editable `InlineName`). */
  name?: ReactNode
  /** Extra frame classes (drop feedback while dragging). */
  frameClassName?: string
  children?: ReactNode
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'>

/** A resource: neutral card, thin category bar, catalog icon (README §10). */
export const ResourceCard = forwardRef<HTMLDivElement, CardProps>(function ResourceCard(
  { data, selected, name, frameClassName, children, className, style, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      {...rest}
      style={{ ...style, ...toned(data, selected) }}
      data-tone={data.tone ?? undefined}
      className={cn(
        'group rounded-node bg-node shadow-1 relative flex h-full w-full items-center gap-2.5 border px-3',
        'transition-[box-shadow,opacity] duration-(--duration-fast)',
        selected ? 'border-node-selected ring-node-selected ring-2' : 'border-node-border',
        data.pending && 'border-dashed opacity-(--diff-ghost-opacity)',
        frameClassName,
        data.diff && DIFF_FRAME[data.diff],
        className,
      )}
      data-testid={`node-${data.name}`}
    >
      {data.diff && <DiffMark diff={data.diff} />}
      <KindIcon src={data.iconUrl} category={data.category} label={data.kindLabel} size={28} />
      <div className="min-w-0 flex-1 leading-tight">
        {name ?? (
          <span
            className={cn(
              'block truncate text-sm font-medium',
              data.diff === 'removed' && 'line-through',
            )}
            title={data.name}
          >
            {data.name}
          </span>
        )}
        <span className="text-2xs text-ink-3 block truncate">{data.kindLabel}</span>
      </div>
      {data.badges && <NodeBadges badges={data.badges} />}
      {children}
    </div>
  )
})

/** VPC, subnet…: a calm frame. Subnets dashed, VPCs solid. */
export const ContainerFrame = forwardRef<HTMLDivElement, CardProps & { hint?: ReactNode }>(
  function ContainerFrame(
    { data, selected, name, frameClassName, hint, children, className, style, ...rest },
    ref,
  ) {
    const dashed = /subnet/.test(data.kind)
    return (
      <div
        ref={ref}
        {...rest}
        style={{ ...style, ...toned(data, selected, true) }}
        data-tone={data.tone ?? undefined}
        className={cn(
          'rounded-container bg-container relative h-full w-full border-[1.5px]',
          dashed ? 'border-dashed' : 'border-solid',
          'transition-[box-shadow,border-color] duration-(--duration-fast)',
          selected ? 'border-node-selected' : 'border-container-border',
          frameClassName,
          data.pending && 'opacity-(--diff-ghost-opacity)',
          data.diff && DIFF_FRAME[data.diff],
          className,
        )}
        data-testid={`container-${data.name}`}
      >
        {data.diff && <DiffMark diff={data.diff} />}
        <div className="flex h-10 items-center gap-2 px-3">
          <KindIcon src={data.iconUrl} category={data.category} label={data.kindLabel} size={18} />
          {name ?? <span className="truncate text-sm font-medium">{data.name}</span>}
          <span className="text-2xs text-ink-3 truncate">{data.kindLabel}</span>
          {data.badges && <NodeBadges badges={data.badges} dense />}
        </div>
        {hint}
        {children}
      </div>
    )
  },
)

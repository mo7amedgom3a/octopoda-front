import {
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  Info,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'

export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low' | 'info'
export type SyncStatus = 'healthy' | 'degraded' | 'stale' | 'error' | 'idle'

interface Style {
  icon: LucideIcon
  label: string
  /** Chip background + text (WCAG AA pair). */
  chip: string
  /** Icon color. */
  tone: string
}

export const SEVERITY: Record<SeverityLevel, Style> = {
  critical: {
    icon: OctagonAlert,
    label: 'Critical',
    chip: 'bg-sev-critical-bg text-sev-critical-fg',
    tone: 'text-sev-critical',
  },
  high: {
    icon: TriangleAlert,
    label: 'High',
    chip: 'bg-sev-high-bg text-sev-high-fg',
    tone: 'text-sev-high',
  },
  medium: {
    icon: TriangleAlert,
    label: 'Medium',
    chip: 'bg-sev-medium-bg text-sev-medium-fg',
    tone: 'text-sev-medium',
  },
  low: { icon: Info, label: 'Low', chip: 'bg-sev-low-bg text-sev-low-fg', tone: 'text-sev-low' },
  info: {
    icon: Info,
    label: 'Info',
    chip: 'bg-sev-info-bg text-sev-info-fg',
    tone: 'text-sev-info',
  },
}

/** Sync has only solid tokens: neutral chip, colored icon. */
export const SYNC: Record<SyncStatus, Style> = {
  healthy: {
    icon: CircleCheck,
    label: 'Healthy',
    chip: 'bg-muted text-ink-2',
    tone: 'text-sync-healthy',
  },
  degraded: {
    icon: TriangleAlert,
    label: 'Degraded',
    chip: 'bg-muted text-ink-2',
    tone: 'text-sync-degraded',
  },
  stale: { icon: Clock, label: 'Stale', chip: 'bg-muted text-ink-2', tone: 'text-sync-stale' },
  error: { icon: CircleX, label: 'Error', chip: 'bg-muted text-ink-2', tone: 'text-sync-error' },
  idle: { icon: CircleDashed, label: 'Idle', chip: 'bg-muted text-ink-2', tone: 'text-sync-idle' },
}

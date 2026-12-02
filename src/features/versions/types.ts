import type { DiffOut, FindingsDeltaOut, VersionGraphOut, VersionOut } from '@/shared/api/sdk'

export type Version = VersionOut
export type VersionGraph = VersionGraphOut
export type VersionDiff = DiffOut
export type VersionFindingsDelta = FindingsDeltaOut
export type DiffKind = 'added' | 'changed' | 'removed'

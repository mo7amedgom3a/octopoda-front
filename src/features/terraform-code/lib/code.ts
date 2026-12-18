import type { CodeValidationOut, TerraformCodeOut, TerraformCodesOut } from '@/shared/api/sdk'

/** Which Terraform the platform uses, in one word for the header badge. */
export type CodeState = 'static' | 'code' | 'stale'

export function codeState(codes: TerraformCodesOut | undefined): CodeState {
  const approved = codes?.approved
  if (!approved) return 'static'
  return approved.stale ? 'stale' : 'code'
}

export const CODE_LABEL: Record<CodeState, string> = {
  static: 'Static render',
  code: 'Agent code',
  stale: 'Agent code is stale',
}

export const CODE_HINT: Record<CodeState, string> = {
  static: 'No approved code revision yet: exports use the deterministic render',
  code: 'The approved code revision is used for exports, this view and the git PR',
  stale:
    'The architecture changed since the approved code: exports fall back to the static render until a new revision is approved',
}

/** The draft waiting for a person, if the newest revision is one. */
export function pendingCode(codes: TerraformCodesOut | undefined): TerraformCodeOut | null {
  const latest = codes?.latest
  return latest && latest.status === 'draft' ? latest : null
}

/** "fmt ✓ · init ✓ · validate ✗ · plan –" */
export function codeStepsText(validation: CodeValidationOut | undefined): string | null {
  const steps = validation?.steps ?? []
  if (steps.length === 0) return null
  return steps.map((step) => `${step.name} ${step.skipped ? '–' : step.ok ? '✓' : '✗'}`).join(' · ')
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** "+3 ~1 −0" from the sandbox plan, or null when no plan ran. */
export function planCountsText(validation: CodeValidationOut | undefined): string | null {
  const plan = validation?.plan
  if (!plan || plan.skipped) return null
  const replace = count(plan.replace)
  const text = `+${count(plan.add)} ~${count(plan.change)} −${count(plan.destroy)}`
  return replace > 0 ? `${text} ±${replace}` : text
}

/** What the reviewer sees as the verdict of one revision. */
export type Verdict = 'passed' | 'failed' | 'unverified'

export function verdict(code: TerraformCodeOut): Verdict {
  if (!code.validation.verified) return 'unverified'
  return code.validation.passed && code.contract.passed ? 'passed' : 'failed'
}

/** Why Approve is disabled, or null when it is allowed. */
export function approveBlocker(code: TerraformCodeOut): string | null {
  if (code.status !== 'draft') return 'Only a draft can be approved'
  if (code.stale) return 'The architecture changed since this draft: generate an update first'
  if (!code.validation.verified) {
    return code.validation.skipped
      ? `Not verified: ${code.validation.skipped}`
      : 'Not verified in the sandbox yet'
  }
  if (!code.contract.passed) return 'The contract check has errors'
  if (!code.validation.passed) return 'The sandbox checks failed'
  return null
}

export interface Diagnostic {
  severity: string
  summary: string
  file: string | null
  line: number | null
}

/** Sandbox diagnostics, normalised (they arrive as loose JSON). */
export function diagnostics(validation: CodeValidationOut | undefined): Diagnostic[] {
  return (validation?.diagnostics ?? []).map((item) => ({
    severity: typeof item.severity === 'string' ? item.severity : 'error',
    summary:
      typeof item.summary === 'string'
        ? item.summary
        : typeof item.detail === 'string'
          ? item.detail
          : 'Diagnostic',
    file: typeof item.file === 'string' ? item.file : null,
    line: typeof item.line === 'number' ? item.line : null,
  }))
}

/** `modules/network/main.tf:12` */
export function location(file: string | null | undefined, line: number | null | undefined): string {
  if (!file) return ''
  return line ? `${file}:${line}` : file
}

export type PatchLineKind = 'add' | 'remove' | 'hunk' | 'meta' | 'context'

export interface PatchLine {
  kind: PatchLineKind
  text: string
}

/** A unified diff, one classified line at a time (for coloured rendering). */
export function patchLines(patch: string | undefined): PatchLine[] {
  if (!patch) return []
  return patch
    .replace(/\n$/, '')
    .split('\n')
    .map((text): PatchLine => {
      if (text.startsWith('+++') || text.startsWith('---')) return { kind: 'meta', text }
      if (text.startsWith('@@')) return { kind: 'hunk', text }
      if (text.startsWith('+')) return { kind: 'add', text }
      if (text.startsWith('-')) return { kind: 'remove', text }
      return { kind: 'context', text }
    })
}

/** Who made a revision, for the history list. */
export function authorText(code: TerraformCodeOut): string {
  if (code.origin === 'edit') return 'Edited by a person'
  if (code.origin === 'static') return 'Static fallback'
  return 'Agent'
}

/** Files of a revision as `{path: content}`, for an edit. */
export function filesMap(code: TerraformCodeOut): Record<string, string> {
  return Object.fromEntries((code.files ?? []).map((file) => [file.path, file.content]))
}

/** Only the files whose text differs from `original`; null when nothing changed. */
export function changedFiles(
  original: Record<string, string>,
  edited: Record<string, string>,
): Record<string, string> | null {
  const same =
    Object.keys(original).length === Object.keys(edited).length &&
    Object.entries(edited).every(([path, text]) => original[path] === text)
  return same ? null : edited
}

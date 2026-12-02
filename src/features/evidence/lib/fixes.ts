import type { FindingOut } from '@/shared/api/sdk'

/**
 * One-click fixes, keyed by Checkov rule. The backend exposes `POST /findings/{f}/fix` with
 * `{title, ops}` and validates through the warehouse, but it does not store the fix on the finding
 * (`Finding.fix` is never populated), so the client supplies the ops. This table is the stop-gap;
 * when the backend fills `Finding.fix` this file goes away. Values follow the catalog's provider
 * JSON schema (Terraform blocks are one-item lists).
 */
export interface FixChange {
  /** The Terraform attribute under `/overrides`. */
  field: string
  value: unknown
}

interface RuleFix {
  title: string
  kind: string
  changes: FixChange[]
}

const KMS = [
  {
    rule: [
      { apply_server_side_encryption_by_default: [{ sse_algorithm: 'aws:kms' }] },
    ],
  },
]

export const RULE_FIXES: Readonly<Record<string, RuleFix>> = {
  CKV_AWS_19: {
    title: 'Encrypt the bucket with KMS',
    kind: 'aws_s3_bucket',
    changes: [{ field: 'server_side_encryption_configuration', value: KMS }],
  },
  CKV_AWS_145: {
    title: 'Encrypt the bucket with KMS',
    kind: 'aws_s3_bucket',
    changes: [{ field: 'server_side_encryption_configuration', value: KMS }],
  },
  CKV_AWS_21: {
    title: 'Enable object versioning',
    kind: 'aws_s3_bucket',
    changes: [{ field: 'versioning', value: [{ enabled: true }] }],
  },
  CKV_AWS_27: {
    title: 'Encrypt the queue at rest',
    kind: 'aws_sqs_queue',
    changes: [{ field: 'sqs_managed_sse_enabled', value: true }],
  },
  CKV_AWS_16: {
    title: 'Encrypt database storage',
    kind: 'aws_db_instance',
    changes: [{ field: 'storage_encrypted', value: true }],
  },
  CKV_AWS_17: {
    title: 'Make the database private',
    kind: 'aws_db_instance',
    changes: [{ field: 'publicly_accessible', value: false }],
  },
  CKV_AWS_157: {
    title: 'Run the database in two AZs',
    kind: 'aws_db_instance',
    changes: [{ field: 'multi_az', value: true }],
  },
  CKV_AWS_293: {
    title: 'Protect the database from deletion',
    kind: 'aws_db_instance',
    changes: [{ field: 'deletion_protection', value: true }],
  },
  CKV_AWS_118: {
    title: 'Enable enhanced database monitoring',
    kind: 'aws_db_instance',
    changes: [{ field: 'monitoring_interval', value: 60 }],
  },
  CKV_AWS_50: {
    title: 'Enable X-Ray tracing',
    kind: 'aws_lambda_function',
    changes: [{ field: 'tracing_config', value: [{ mode: 'Active' }] }],
  },
  CKV_AWS_115: {
    title: 'Cap the function’s concurrency',
    kind: 'aws_lambda_function',
    changes: [{ field: 'reserved_concurrent_executions', value: 100 }],
  },
  CKV_AWS_338: {
    title: 'Keep logs for a year',
    kind: 'aws_cloudwatch_log_group',
    changes: [{ field: 'retention_in_days', value: 365 }],
  },
  CKV_AWS_66: {
    title: 'Set log retention',
    kind: 'aws_cloudwatch_log_group',
    changes: [{ field: 'retention_in_days', value: 365 }],
  },
  CKV_AWS_150: {
    title: 'Protect the load balancer from deletion',
    kind: 'aws_lb',
    changes: [{ field: 'enable_deletion_protection', value: true }],
  },
  CKV_AWS_131: {
    title: 'Drop invalid HTTP headers',
    kind: 'aws_lb',
    changes: [{ field: 'drop_invalid_header_fields', value: true }],
  },
}

export interface FixPlan {
  title: string
  /** The rule's expected component kind, when it is known. */
  kind: string
  changes: FixChange[]
  ops: Array<{
    op: 'component.update'
    targetId: string
    path: string
    value: unknown
  }>
}

/** JSON pointer escaping for an object key (`~0` for `~`, `~1` for `/`). */
export function pointerKey(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1')
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    )
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * The ops for this finding, minus changes the live graph already has. `null` when the rule has no
 * one-click fix, the component is unknown, the component kind disagrees with the rule, or every
 * field is already correct.
 */
export function planFix(
  finding: Pick<FindingOut, 'ruleId' | 'componentId'>,
  overrides: Readonly<Record<string, unknown>> = {},
  kind?: string | null,
): FixPlan | null {
  const rule = RULE_FIXES[finding.ruleId]
  if (!rule || !finding.componentId) return null
  if (kind && kind !== rule.kind) return null
  const changes = rule.changes.filter(
    (change) => stable(overrides[change.field]) !== stable(change.value),
  )
  if (changes.length === 0) return null
  return {
    title: rule.title,
    kind: rule.kind,
    changes,
    ops: changes.map((change) => ({
      op: 'component.update',
      targetId: finding.componentId as string,
      path: `/overrides/${pointerKey(change.field)}`,
      value: change.value,
    })),
  }
}

/** Whether a rule is known to have a one-click fix (the button shows even before overrides load). */
export function hasOneClickFix(ruleId: string): boolean {
  return ruleId in RULE_FIXES
}

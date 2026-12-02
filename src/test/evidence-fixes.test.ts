import { RULE_FIXES, hasOneClickFix, planFix, pointerKey } from '@/features/evidence'

describe('one-click fixes', () => {
  it('builds component.update ops against the catalog attribute', () => {
    const plan = planFix({ ruleId: 'CKV_AWS_19', componentId: 'cmp_bucket' })
    expect(plan?.title).toBe('Encrypt the bucket with KMS')
    expect(plan?.kind).toBe('aws_s3_bucket')
    expect(plan?.ops).toEqual([
      {
        op: 'component.update',
        targetId: 'cmp_bucket',
        path: '/overrides/server_side_encryption_configuration',
        value: [
          {
            rule: [{ apply_server_side_encryption_by_default: [{ sse_algorithm: 'aws:kms' }] }],
          },
        ],
      },
    ])
  })

  it('escapes JSON pointer keys', () => {
    expect(pointerKey('a/b~c')).toBe('a~1b~0c')
  })

  it('skips a field the live graph already has, comparing by value not key order', () => {
    const already = {
      server_side_encryption_configuration: [
        {
          rule: [{ apply_server_side_encryption_by_default: [{ sse_algorithm: 'aws:kms' }] }],
        },
      ],
    }
    expect(
      planFix(
        { ruleId: 'CKV_AWS_19', componentId: 'cmp_bucket' },
        already as Record<string, unknown>,
      ),
    ).toBeNull()
  })

  it('refuses a rule on the wrong kind, an unknown rule, or no component', () => {
    expect(
      planFix({ ruleId: 'CKV_AWS_19', componentId: 'cmp_q' }, {}, 'aws_sqs_queue'),
    ).toBeNull()
    expect(planFix({ ruleId: 'CKV_NOPE', componentId: 'cmp_x' })).toBeNull()
    expect(planFix({ ruleId: 'CKV_AWS_19', componentId: null })).toBeNull()
  })

  it('only advertises rules it can build', () => {
    expect(hasOneClickFix('CKV_AWS_19')).toBe(true)
    expect(hasOneClickFix('CKV_NOPE')).toBe(false)
    expect(Object.keys(RULE_FIXES)).toContain('CKV_AWS_157')
  })
})

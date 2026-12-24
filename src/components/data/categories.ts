export type KindCategory =
  | 'compute'
  | 'network'
  | 'data'
  | 'analytics'
  | 'ai'
  | 'messaging'
  | 'security'
  | 'observability'
  | 'generic'

const BAR: Record<KindCategory, string> = {
  compute: 'bg-cat-compute',
  network: 'bg-cat-network',
  data: 'bg-cat-data',
  analytics: 'bg-cat-analytics',
  ai: 'bg-cat-ai',
  messaging: 'bg-cat-messaging',
  security: 'bg-cat-security',
  observability: 'bg-cat-observability',
  generic: 'bg-cat-generic',
}

const RULES: [RegExp, KindCategory][] = [
  [/compute|lambda|container|serverless|ec2|ecs|function/, 'compute'],
  [/network|vpc|subnet|gateway|route|dns|cdn|load.?balanc|\blb\b|edge/, 'network'],
  [/data|storage|database|\bdb\b|s3|bucket|cache/, 'data'],
  [/analytic|athena|glue|quicksight|emr|redshift/, 'analytics'],
  [/\bai\b|\bml\b|machine learning|artificial[- ]intelligence|sagemaker|bedrock|kendra/, 'ai'],
  [/messag|queue|sqs|sns|stream|event|integration/, 'messaging'],
  [/secur|iam|identity|kms|secret|firewall|waf/, 'security'],
  [/observ|monitor|log|metric|trace|cloudwatch|management/, 'observability'],
]

/** Map a catalog category (free text) onto the 7 design categories (README §4). */
export function toCategory(raw: string | null | undefined): KindCategory {
  const s = (raw ?? '').toLowerCase()
  if (s in BAR) return s as KindCategory
  return RULES.find(([re]) => re.test(s))?.[1] ?? 'generic'
}

export function categoryBarClass(raw: string | null | undefined) {
  return BAR[toCategory(raw)]
}

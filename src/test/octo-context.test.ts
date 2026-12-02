import {
  cursorContext,
  firstChangedLine,
  handlesIn,
  intentsFor,
  kindIndex,
  type OctoLanguage,
} from '@/features/dsl-editor'

const kind = (
  token: string,
  typeKey: string,
  extra: Partial<OctoLanguage['kinds'][number]> = {},
) => ({
  token,
  typeKey,
  aliases: [],
  displayName: token,
  container: false,
  parents: [],
  companions: [],
  freeForm: false,
  attributes: [],
  connections: [],
  ...extra,
})

const lang: OctoLanguage = {
  id: 'octo',
  version: '0.1',
  extensions: ['.octo'],
  lineComment: '#',
  keywords: ['architecture', 'of'],
  intents: [],
  monarch: {},
  kinds: [
    kind('lambda', 'aws_lambda_function', {
      aliases: ['function'],
      attributes: [
        { key: 'memory_size', type: 'number', default: 128 },
        { key: 'runtime', type: 'string', enum: ['python3.12', 'nodejs22.x'] },
        { key: 'publish', type: 'boolean' },
      ],
      connections: [{ target: 'sqs', intents: ['publishes_to'], actions: [] }],
    }),
    kind('sqs', 'aws_sqs_queue', { aliases: ['queue'] }),
    kind('s3', 'aws_s3_bucket'),
  ],
}
const kinds = kindIndex(lang)
const doc = 'architecture a\nlambda orders memory_size=512\nsqs orders-queue\ns3 invoices\n'

describe('.octo cursor context', () => {
  it('knows the line start, attributes and values', () => {
    expect(cursorContext('  la', kinds)).toEqual({ type: 'line-start', prefix: 'la' })
    const attr = cursorContext('lambda orders memory_size=512 ', kinds)
    expect(attr).toMatchObject({ type: 'attribute', used: ['memory_size'], prefix: '' })
    expect(cursorContext('function orders runtime=py', kinds)).toMatchObject({
      type: 'value',
      key: 'runtime',
      prefix: 'py',
    })
    expect(cursorContext('lambda orders of ', kinds)).toEqual({ type: 'owner', prefix: '' })
    expect(cursorContext('# lambda ', kinds)).toEqual({ type: 'none' })
    expect(cursorContext('lambda orders description="a b" ', kinds)).toMatchObject({
      type: 'attribute',
      used: ['description'],
    })
  })

  it('walks a connection: handle → -> → target → : → intent', () => {
    expect(cursorContext('orders ', kinds)).toEqual({ type: 'after-handle', from: 'orders' })
    expect(cursorContext('orders -> ', kinds)).toEqual({
      type: 'edge-target',
      from: 'orders',
      prefix: '',
    })
    expect(cursorContext('orders -> orders-queue : pub', kinds)).toEqual({
      type: 'edge-intent',
      from: 'orders',
      to: 'orders-queue',
      prefix: 'pub',
    })
  })

  it('finds handles and the intents allowed between their kinds', () => {
    const handles = handlesIn(doc, kinds)
    expect([...handles.keys()]).toEqual(['orders', 'orders-queue', 'invoices'])
    expect(intentsFor(handles.get('orders'), handles.get('orders-queue'))).toEqual(['publishes_to'])
    expect(intentsFor(handles.get('orders'), handles.get('invoices'))).toEqual([])
  })

  it('points the change set ref at the first changed line', () => {
    expect(firstChangedLine(doc, doc.replace('memory_size=512', 'memory_size=1024'))).toBe(2)
    expect(firstChangedLine(doc, doc + 'sqs dlq\n')).toBe(5)
  })
})

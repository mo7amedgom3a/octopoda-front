import { buildFileTree, defaultFile, flattenFiles } from '@/features/versions'

const FILES = [
  { path: 'versions.tf' },
  { path: 'network/vpc.tf' },
  { path: 'network/subnets/private.tf' },
  { path: 'lambda.tf' },
  { path: 'network/subnets/public.tf' },
]

describe('buildFileTree', () => {
  it('nests folders, sorts folders before files and keeps the full path', () => {
    const tree = buildFileTree(FILES)
    expect(tree.map((node) => `${node.kind}:${node.name}`)).toEqual([
      'folder:network',
      'file:lambda.tf',
      'file:versions.tf',
    ])
    const network = tree[0]!
    expect(network.children.map((node) => node.path)).toEqual([
      'network/subnets',
      'network/vpc.tf',
    ])
    expect(network.children[0]?.children.map((node) => node.path)).toEqual([
      'network/subnets/private.tf',
      'network/subnets/public.tf',
    ])
  })

  it('flattens in display order and picks main.tf as the initial file', () => {
    const tree = buildFileTree(FILES)
    expect(flattenFiles(tree).map((file) => file.path)).toEqual([
      'network/subnets/private.tf',
      'network/subnets/public.tf',
      'network/vpc.tf',
      'lambda.tf',
      'versions.tf',
    ])
    expect(defaultFile(buildFileTree([{ path: 'modules/x/main.tf' }, { path: 'versions.tf' }]))).toBe(
      'modules/x/main.tf',
    )
  })
})

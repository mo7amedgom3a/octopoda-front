// Versions — public API of this feature. Other code imports only from here.
export { VersionsScreen, type VersionsSearch } from './components/VersionsScreen'
export { TerraformScreen } from './components/TerraformScreen'
export { TerraformIcon } from './components/TerraformIcon'
export {
  describeDiff,
  diffKinds,
  layoutVersionFlow,
  toGraphData,
  unionGraph,
  type ComponentChange,
  type EdgeChange,
  type VersionFlow,
} from './lib/graph'
export type { DiffKind, Version, VersionDiff, VersionFindingsDelta, VersionGraph } from './types'
export {
  buildFileTree,
  defaultFile,
  flattenFiles,
  type FileNode,
  type RenderedFile,
} from './lib/files'

// Versions — public API of this feature. Other code imports only from here.
export { VersionsScreen, type VersionsSearch } from './components/VersionsScreen'
export { TerraformScreen, type TerraformSearch } from './components/TerraformScreen'
export { TerraformModuleView } from './components/TerraformPreview'
export type { TerraformSource } from './api/preview'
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
  changedFolders,
  changedLines,
  defaultFile,
  fileStatuses,
  flattenFiles,
  type FileStatus,
  type FileNode,
  type RenderedFile,
} from './lib/files'

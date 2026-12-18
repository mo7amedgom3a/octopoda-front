// Sandbox: the architecture's workbench (start, shells, Load Terraform). Public API of this feature.
export { QuickCommands } from './components/QuickCommands'
export { SandboxControls, StartSandbox } from './components/SandboxControls'
export { WorkspacesScreen } from './components/WorkspacesScreen'
export { openShell, useSandboxShells } from './hooks/useSandbox'
export { projectWorkspacesQuery, sandboxQuery } from './api/queries'
export {
  MAX_SHELLS,
  QUICK_COMMANDS,
  nextShellSession,
  phaseOf,
  shellTabs,
  timeLeft,
  type SandboxPhase,
} from './lib/sandbox'

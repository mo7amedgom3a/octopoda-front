import type { Role } from '@/shared/api/generated/types.gen'
import { useSession } from '@/stores/session.store'

/** Actions gated in the UI (backlog §6). The server is the authority; this only hides or disables. */
export type Action =
  | 'read'
  | 'edit' // canvas / .octo edits, change sets
  | 'propose'
  | 'decide' // accept / reject proposals
  | 'import'
  | 'export'
  | 'scan'
  | 'waive'
  | 'fix'
  | 'agent'
  | 'workspace'
  | 'manage-project' // create / rename / archive projects and architectures
  | 'bind-repo'
  | 'scan-policy'
  | 'tokens'
  | 'audit'
  | 'connect' // create your own MCP token (engineer+)

const ENGINEER: ReadonlySet<Action> = new Set([
  'read',
  'edit',
  'propose',
  'decide',
  'import',
  'export',
  'scan',
  'waive',
  'fix',
  'agent',
  'workspace',
  'manage-project',
  'connect',
])
const ADMIN: ReadonlySet<Action> = new Set([
  ...ENGINEER,
  'bind-repo',
  'scan-policy',
  'tokens',
  'audit',
])

const BY_ROLE: Record<Role, ReadonlySet<Action>> = {
  viewer: new Set(['read']),
  engineer: ENGINEER,
  admin: ADMIN,
  owner: ADMIN,
}

export function can(role: Role | null | undefined, action: Action): boolean {
  return role ? BY_ROLE[role].has(action) : false
}

export const MIN_ROLE: Record<Action, Role> = Object.fromEntries(
  (['read', ...ENGINEER, ...ADMIN] as Action[]).map((a) => [
    a,
    can('viewer', a) ? 'viewer' : can('engineer', a) ? 'engineer' : 'admin',
  ]),
) as Record<Action, Role>

export function usePermission(action: Action): boolean {
  return can(
    useSession((s) => s.role),
    action,
  )
}

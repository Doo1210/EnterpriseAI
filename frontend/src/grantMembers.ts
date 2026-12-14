import { organizationPickerRows } from './organizationPicker'
import {
  grantPolicyField, managedPermissionLabels, managedPermissionLevel, memberGrantPermissions, memberGrantPolicy,
  type ManagedResourcePermission, type ResourceGrant,
} from './resourceGovernance'
import type { OrganizationDepartment, OrganizationGroup } from './stores/organizationAdminData'
import type { User } from './stores/platform'

export type GrantScope = { subject: Exclude<ResourceGrant['subject'], 'member'>; id: string }
export type GrantSelection = { ids: string[]; checked: boolean; scope?: GrantScope; groupId?: string }
export const permissionLabels = { ...managedPermissionLabels, view: '可查看' }
export type PermissionLevel = keyof typeof permissionLabels
export type MemberValue<P extends PermissionLevel = ManagedResourcePermission> =
  Pick<ResourceGrant, 'quota' | 'period' | 'sourceGroupIds'> & { permission: P; scope?: GrantScope }
export type MemberEdits<P extends PermissionLevel = ManagedResourcePermission> = Map<string, MemberValue<P> | null>
export const scopeKey = ({ subject, id }: Pick<ResourceGrant, 'subject' | 'id'>) => subject + ':' + id

// Use the same traversal as the organization picker, even when branches are collapsed.
export function grantDirectory(departments: OrganizationDepartment[], users: User[], groups: OrganizationGroup[]) {
  const rows = organizationPickerRows(departments, users, '', new Set(), false)
  const byId = new Map(users.map(user => [user.id, user]))
  const scopes = new Map<string, string[]>()
  const branches: { id: string; name: string }[] = []
  const people = rows.flatMap(row => {
    branches.length = row.depth
    if (row.subject === 'department') {
      branches.push(row)
      scopes.set(scopeKey(row), [])
      return []
    }
    const user = byId.get(row.id)!
    for (const branch of branches) scopes.get('department:' + branch.id)!.push(user.id)
    const department = branches.at(-1)?.name || user.department || '未分配组织'
    const path = branches.map(branch => branch.name).join(' / ')
    const login = user.loginName || user.id
    return [{ user, id: user.id, name: user.name, department, login, path,
      search: [user.name, login, department, path].join(' ').toLocaleLowerCase() }]
  })
  scopes.set('everyone:*', people.map(person => person.id))
  for (const group of groups) scopes.set('group:' + group.id, group.memberIds.filter(id => byId.has(id)))
  return { rows, people, byId: new Map(people.map(item => [item.id, item])), scopes, groups }
}
export type GrantDirectory = ReturnType<typeof grantDirectory>
export type PermissionRow<P extends PermissionLevel> = Omit<GrantDirectory['people'][number], 'user'> & {
  user?: User
  value?: MemberValue<P>
  locked?: boolean
  retained?: string
  origin?: string
  dismissed?: boolean
}
export const matchesMember = (item: { search: string }, search: string) =>
  search.trim().toLocaleLowerCase().split(/\s+/).every(term => item.search.includes(term))

export function indexGrants(grants: ResourceGrant[], directory: GrantDirectory) {
  const index = new Map<string, ResourceGrant[]>()
  for (const grant of grants) {
    if (grant.subject === 'group' && !directory.groups.some(group => group.id === grant.id && group.enabled)) continue
    const ids = grant.subject === 'member' ? [grant.id] : directory.scopes.get(scopeKey(grant)) ?? []
    for (const id of ids) {
      if (!memberGrantPermissions(grant, id).length) continue
      const sources = index.get(id) ?? []
      sources.push(grant)
      index.set(id, sources)
    }
  }
  return index
}

export function memberValue(id: string, sources: ResourceGrant[]): MemberValue {
  const permission = managedPermissionLevel(sources.flatMap(g => memberGrantPermissions(g, id)))!
  const limit = sources.find(g => !g.quota) ?? sources.reduce((best, g) => (g.quota ?? 0) > (best.quota ?? 0) ? g : best)
  return { permission, quota: limit.quota, period: limit.quota ? limit.period ?? 'month' : undefined }
}

export const sameLimit = (a: MemberValue<PermissionLevel>, b: MemberValue<PermissionLevel>) =>
  a.quota === b.quota && (!a.quota || a.period === b.period)

function personalGrant(id: string, value: MemberValue): ResourceGrant {
  const grant: ResourceGrant = { subject: 'member', id, permission: value.permission }
  if (value.sourceGroupIds?.length) grant.sourceGroupIds = [...value.sourceGroupIds]
  if (value.quota != null) {
    grant.quota = value.quota
    grant.period = value.period ?? 'month'
  }
  return grant
}

// Only write exceptions on the affected source. Never expand an existing department into direct grants.
function withOverrides(grant: ResourceGrant, overrides: Map<string, ManagedResourcePermission | null>) {
  const policy = memberGrantPolicy(grant)
  const permissions = policy?.permissions ?? [grant.permission]
  const base = managedPermissionLevel(permissions)
  const members = new Map(policy?.members?.map(entry => [entry.id, entry.permissions]))
  for (const [id, level] of overrides) {
    if ((level ?? undefined) === base) members.delete(id)
    else members.set(id, level ? [level] : [])
  }
  const result = { ...grant }
  const field = grantPolicyField(grant)
  if (!members.size && base === grant.permission) delete result[field]
  else result[field] = { permissions, members: Array.from(members, ([id, permissions]) => ({ id, permissions })) }
  return result
}

export function applyMemberEdits(
  saved: ResourceGrant[], directory: GrantDirectory, sources: Map<string, ResourceGrant[]>, edits: MemberEdits,
) {
  const addedScopes = new Map<string, GrantScope>()
  const direct = new Map<string, ResourceGrant>()
  const overrides = new Map<string, Map<string, ManagedResourcePermission | null>>()
  const savedKeys = new Set(saved.map(scopeKey))
  function setOverride(key: string, id: string, permission: ManagedResourcePermission | null) {
    const values = overrides.get(key) ?? new Map()
    values.set(id, permission)
    overrides.set(key, values)
  }
  for (const [id, edit] of edits) {
    const existing = sources.get(id)
    if (!existing) {
      if (!edit) continue
      const scope = edit.scope
      // Overlapping bulk selections can include both a live department and a fixed group roster.
      if (!scope || edit.quota != null || edit.sourceGroupIds?.length) direct.set(id, personalGrant(id, edit))
      if (!scope || edit.quota != null) continue
      if (savedKeys.has(scopeKey(scope))) setOverride(scopeKey(scope), id, edit.permission)
      else addedScopes.set(scopeKey(scope), scope)
      continue
    }
    const original = memberValue(id, existing)
    const changeLimit = edit && !sameLimit(edit, original)
    if (changeLimit) direct.set(id, personalGrant(id, edit))
    const preferred = existing.find(g => g.subject === 'member') ?? existing[0]!
    for (const source of existing) {
      const current = memberGrantPermissions(source, id)[0]!
      // When raising access, update one source. When lowering, remove any higher grants for this person.
      if (edit && !changeLimit && (current === edit.permission || (source !== preferred && edit.permission !== 'use'))) continue
      setOverride(scopeKey(source), id, changeLimit ? null : edit?.permission ?? null)
    }
  }
  const next: ResourceGrant[] = []
  for (const grant of saved) {
    const key = scopeKey(grant)
    const changes = overrides.get(key)
    if (!changes) next.push(grant)
    else if (grant.subject === 'member') {
      const permission = changes.get(grant.id)
      if (permission) next.push({ ...grant, permission })
      else if (direct.has(grant.id)) {
        next.push({ ...grant, quota: undefined, period: undefined, ...direct.get(grant.id)! })
        direct.delete(grant.id)
      }
    } else {
      const updated = withOverrides(grant, changes)
      if (directory.scopes.get(key)?.some(id => memberGrantPermissions(updated, id).length)) next.push(updated)
    }
  }
  for (const [key, scope] of addedScopes) {
    const changes = new Map<string, ManagedResourcePermission | null>()
    const ids = directory.scopes.get(key) ?? []
    const requested = new Set<ManagedResourcePermission>()
    for (const id of ids) {
      const edit = edits.get(id)
      if (edit?.scope && scopeKey(edit.scope) === key && edit.quota == null) {
        changes.set(id, edit.permission)
        requested.add(edit.permission)
      } else changes.set(id, null)
    }
    if (!requested.size) continue
    const base = requested.size === 1 ? [...requested][0]! : 'use'
    next.push(withOverrides({ ...scope, permission: base }, changes))
  }
  return [...next, ...direct.values()]
}

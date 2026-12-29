import { pluginTypeLabel } from '../extensionCatalog'
import { organizationRoleLabels } from './organizationAdminData'

export interface OrganizationRole {
  id: string
  name: string
  description: string
  kind: 'business' | 'management'
  systemRole?: keyof typeof organizationRoleLabels
  builtin?: boolean
  enabled: boolean
  capabilityIds: string[]
  developmentAccess?: boolean
  managementPermissions?: ManagementPermission[]
  version: number
}

// 「工作」和「资源」对所有角色固定开放，只有「开发」需要单独保存。
export const portalMenus = {
  development: { id: 'development', name: '开发', home: '/work/development' },
  work: { id: 'work', name: '工作', home: '/work/chat' },
  resources: { id: 'resources', name: '资源', home: '/work/resources' },
} as const

export function hasDevelopmentMenu(role: OrganizationRole) {
  return role.builtin ? role.systemRole === 'developer' : role.developmentAccess === true
}

export function configuredPortalMenus(development: boolean) {
  return Object.values(portalMenus).filter(menu => menu.id !== 'development' || development)
}

export const resourceMenus = ([
  { id: 'assistant', type: '助理', route: 'admin-assistants' },
  { id: 'model', type: '模型', route: 'admin-models' },
  { id: 'skill', type: '技能', route: 'admin-skills' },
  { id: 'mcp', type: 'MCP', route: 'admin-mcp' },
  { id: 'knowledge', type: '知识', route: 'admin-knowledge' },
  { id: 'tool', type: '工具', route: 'admin-tools' },
  { id: 'connector', type: '连接器', route: 'admin-connectors' },
  { id: 'extension', type: '能力扩展', route: 'admin-extensions' },
  { id: 'session-extension', type: '会话扩展', route: 'admin-session-extensions' },
  { id: 'workbench', type: '工作台', route: 'admin-workbenches' },
] as const).map(menu => ({ ...menu, name: pluginTypeLabel(menu.type) }))

const organizationMenus = [
  { id: 'members', name: '用户管理', description: '管理企业部门及普通用户账号。' },
  { id: 'roles', name: '角色与权限', description: '管理其他自定义角色的菜单权限及用户移交。' },
  { id: 'groups', name: '用户分组', description: '维护分组及组内成员。' },
] as const

export const managementPermissions = [
  ...organizationMenus,
  ...resourceMenus.map(({ id, name }) => ({ id, name, description: ['assistant', 'model', 'skill', 'mcp', 'knowledge'].includes(id)
    ? '配置企业' + name + '并管理适用授权。' : '查阅' + name + '目录并管理适用授权。' })),
  { id: 'platform', name: '插件管理', description: '导入、安装与维护插件。' },
  { id: 'assets', name: '资源包管理', description: '导入业务资产包并查看导入记录。' },
] as const

// 旧角色的目录与运行权限仍可读取，新角色按实际菜单选择。
export type ManagementPermission = typeof managementPermissions[number]['id'] | 'appearance' | 'catalog' | 'runs' | `directory:${string}`

export interface RoleMenu {
  id: ManagementPermission
  name: string
  paused?: boolean
}
export interface RoleMenuGroup {
  name: string
  menus: RoleMenu[]
}

// 仅用于系统管理员的权限明细和移交差异，不进入自定义角色可选的菜单。
export const systemSettingsGroup: RoleMenuGroup = {
  name: '系统设置', menus: [{ id: 'appearance', name: '外观设置' }],
}

export function roleMenuGroups(directories: RoleMenu[]): RoleMenuGroup[] {
  return [
    { name: 'Agent 资源', menus: [...resourceMenus.slice(0, 4), ...directories] },
    { name: '插件', menus: resourceMenus.slice(5) },
    { name: '组织与用户', menus: [...organizationMenus] },
    { name: '资产管理', menus: managementPermissions.filter(item => item.id === 'platform' || item.id === 'assets') },
  ]
}

export function configuredAdminMenus(role: OrganizationRole, groups: RoleMenuGroup[]) {
  if (role.systemRole === 'admin') return [...groups, systemSettingsGroup].flatMap(group => group.menus)
  const permissions = permissionsForRole(role)
  return groups.flatMap(group => group.menus).filter(menu => permissions.includes(menu.id))
}

type MenuEntry = { id: string; name: string; paused?: boolean }

export function configuredMenus(role: OrganizationRole, groups: RoleMenuGroup[]): MenuEntry[] {
  return [...configuredPortalMenus(hasDevelopmentMenu(role)), ...configuredAdminMenus(role, groups)]
}

export function menuDifference(previous: MenuEntry[], next: MenuEntry[]) {
  const names = (from: MenuEntry[], to: MenuEntry[]) => from.filter(a => !to.some(b => a.id === b.id)).map(item => item.name)
  return { added: names(next, previous), removed: names(previous, next) }
}

export interface RoleTransfer {
  targetId: string
  sourceVersion: number
  targetVersion: number
  memberIds: string[]
  menuIds: string[]
}

export function permissionsForSystemRole(role: OrganizationRole['systemRole']): readonly ManagementPermission[] {
  switch (role) {
    case 'admin': return [...managementPermissions.map(item => item.id), 'appearance', 'runs', 'catalog']
    case 'operator': return ['runs', 'catalog', ...resourceMenus.map(menu => menu.id)]
    case 'platform-operator': return ['platform', 'catalog', ...resourceMenus.map(menu => menu.id)]
    default: return []
  }
}

export function permissionsForRole(role: OrganizationRole): readonly ManagementPermission[] {
  const permissions = role.managementPermissions ?? permissionsForSystemRole(role.systemRole)
  return permissions.includes('catalog') ? [...new Set([...permissions, ...resourceMenus.map(menu => menu.id)])] : permissions
}

export interface RoleAssignment {
  memberId: string
  roleId: string
  capabilityIds: string[]
  version: number
}

export function managementRoleFor(member: { id: string; role: OrganizationRole['systemRole'] }, roles: OrganizationRole[], assignments: RoleAssignment[]) {
  return roles.find(role => role.kind === 'management' && role.systemRole === member.role
    && assignments.some(assignment => assignment.memberId === member.id && assignment.roleId === role.id))
    ?? roles.find(role => role.builtin && role.systemRole === member.role)
}

export function makeOrganizationRoles(): OrganizationRole[] {
  return [
    { id: 'role-admin', name: '系统管理员', description: '管理全部后台功能，自动获得后续新增的后台菜单权限。', kind: 'management', systemRole: 'admin', builtin: true, enabled: true, capabilityIds: [], version: 1 },
    { id: 'role-member', name: organizationRoleLabels.member, description: '可进入「工作」和「资源」，按授权使用助理、工作台和资源。', kind: 'management', systemRole: 'member', builtin: true, enabled: true, capabilityIds: [], version: 1 },
    { id: 'role-developer', name: organizationRoleLabels.developer, description: '默认进入「开发」编写和调试插件，也可使用「工作」和「资源」。', kind: 'management', systemRole: 'developer', builtin: true, enabled: true, capabilityIds: [], version: 1 },
  ]
}

const formerBuiltinRoles = [
  { systemRole: 'operator', name: '运行运营人员', description: '查看全组织运行与用量，定位依赖异常。' },
  { systemRole: 'platform-operator', name: '平台运维人员', description: '维护插件、外部连接与凭据，查看受影响能力和相关变更。' },
] as const

const formerExampleRoles = [
  { id: 'role-designer', name: '设计工程师', description: '设计图纸处理、资料核对与设计交付协作。', capabilityIds: ['workbench-design', 'assistant-org-et-design', 'knowledge-design', 'employee-design'] },
  { id: 'role-office', name: '通用办公', description: '使用组织文档助理、工作模型和文档总结能力。', capabilityIds: ['assistant-org-documents', 'model-deepseek', 'skill-summary'] },
]

export function migrateOrganizationRoles(roles: OrganizationRole[], assignments: RoleAssignment[], users: ReadonlyArray<{ id: string; role: OrganizationRole['systemRole'] }>) {
  let changed = false
  for (const preset of makeOrganizationRoles()) {
    const saved = roles.find(role => role.id === preset.id)
    if (!saved) {
      roles.push(preset)
      changed = true
    } else if (saved.name !== preset.name || saved.description !== preset.description || !saved.builtin) {
      Object.assign(saved, { name: preset.name, description: preset.description, builtin: true })
      changed = true
    }
  }
  // 已取消的委派身份不能自动升级为全企业的用户管理权限。
  for (const user of users) {
    if (String(user.role) !== 'department-admin') continue
    user.role = 'member'
    changed = true
  }
  for (let index = roles.length - 1; index >= 0; index--) {
    if (String(roles[index]?.systemRole) !== 'department-admin') continue
    const [removed] = roles.splice(index, 1)
    for (let i = assignments.length - 1; i >= 0; i--) {
      if (assignments[i]?.roleId === removed?.id) assignments.splice(i, 1)
    }
    changed = true
  }
  for (const preset of formerBuiltinRoles) {
    const id = `role-${preset.systemRole}`
    const saved = roles.find(role => role.id === id)
    const inherited = users.filter(user => user.role === preset.systemRole && !assignments.some(assignment =>
      assignment.memberId === user.id && roles.some(role => role.id === assignment.roleId && role.systemRole === user.role)))
    if (!inherited.length && !assignments.some(assignment => assignment.roleId === id)) {
      if (saved?.builtin) {
        roles.splice(roles.indexOf(saved), 1)
        changed = true
      }
      continue
    }
    if (!saved) {
      roles.push({ ...preset, id, kind: 'management', enabled: true, capabilityIds: [], version: 1 })
      changed = true
    } else if (saved.builtin) {
      delete saved.builtin
      changed = true
    }
    for (const user of inherited) {
      if (assignments.some(assignment => assignment.memberId === user.id && assignment.roleId === id)) continue
      assignments.push({ memberId: user.id, roleId: id, capabilityIds: [], version: saved?.version ?? 1 })
      changed = true
    }
  }
  for (const example of formerExampleRoles) {
    const index = roles.findIndex(role => role.id === example.id && role.kind === 'business' && role.enabled && role.version === 1
      && role.name === example.name && role.description === example.description
      && role.capabilityIds.length === example.capabilityIds.length && example.capabilityIds.every(id => role.capabilityIds.includes(id)))
    if (index < 0 || assignments.some(assignment => assignment.roleId === example.id)) continue
    roles.splice(index, 1)
    changed = true
  }
  return changed
}

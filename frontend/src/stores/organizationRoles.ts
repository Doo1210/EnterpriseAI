export interface OrganizationRole {
  id: string
  name: string
  description: string
  kind: 'business' | 'management'
  systemRole?: 'admin' | 'department-admin' | 'member' | 'operator' | 'platform-operator'
  builtin?: boolean
  enabled: boolean
  capabilityIds: string[]
  managementPermissions?: ManagementPermission[]
  version: number
}

export const managementPermissions = [
  { id: 'runs', name: '查看运行监管', description: '查看运行总览、运行记录、用量费用及相关变更。' },
  { id: 'catalog', name: '能力与资源', description: '查阅能力与资源目录，并分配模型、助理、技能和工具的适用权限。' },
  { id: 'members', name: '管理委派部门', description: '管理指定部门的普通成员、分配使用权和审核资产申请。' },
  { id: 'platform', name: '管理插件与接入', description: '配置插件、模型连接和连接器，办理版本、启停和检测。' },
] as const

export type ManagementPermission = typeof managementPermissions[number]['id']

export function permissionsForSystemRole(role: OrganizationRole['systemRole']): readonly ManagementPermission[] {
  switch (role) {
    case 'admin': return managementPermissions.map(item => item.id)
    case 'department-admin': return ['members']
    case 'operator': return ['runs', 'catalog']
    case 'platform-operator': return ['platform', 'catalog']
    default: return []
  }
}

export function permissionsForRole(role: OrganizationRole) {
  return role.managementPermissions ?? permissionsForSystemRole(role.systemRole)
}

export function roleRequiresDepartmentScope(role: OrganizationRole) {
  return role.kind === 'management' && role.systemRole !== 'admin' && permissionsForRole(role).includes('members')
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
    { id: 'role-admin', name: '系统管理员', description: '负责全组织的能力与资源、用户与平台管理。', kind: 'management', systemRole: 'admin', builtin: true, enabled: true, capabilityIds: [], version: 1 },
    { id: 'role-member', name: '普通成员', description: '使用工作门户；工作台、助理和资源按使用授权开放。', kind: 'management', systemRole: 'member', builtin: true, enabled: true, capabilityIds: [], version: 1 },
  ]
}

const formerBuiltinRoles = [
  { systemRole: 'department-admin', name: '组织管理员', description: '管理指定部门的普通成员，在委派范围内分配能力。' },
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

import { passwordIssue, passwordResetIssue } from '@/memberAccount'
import type { GroupDecision } from '@/groupGrants'
import { memberGrantPolicy, type ResourceGrant } from '@/resourceGovernance'
import { connectionTargetIssue, hasMcpGrant, mcpCheckState, mcpConnectionChanged, mcpImportConnectionState, mcpImportCredential, mcpImportIssue,
  simulateMcpConnectionTest, storedMcpTest, type McpCheck,
  sameMcpConfig, savedMcpConfig, uniqueMcpName, type McpEditDraft, type McpImportDraft } from '@/mcpConnection'
import { validModelProtocol, validModelProvider } from '@/modelConfiguration'
import { adminCatalogs, adminRunsVisible, adminScenarioRunsVisible } from '@/adminCatalogs'
import { capabilityNodes, dependencyIssues, pluginIssues, pluginRequirementIssues } from '@/adminDependencies'
import { useAdminUsageStore, filterUsage } from './adminUsage'
import { isAdminRunRoute } from '@/adminRunRoutes'
import { computed, shallowRef } from 'vue'
import { defaultAppearance, validAppearance, type OrganizationAppearance } from '@/organizationAppearance'
import { defineStore } from 'pinia'
import { extensionCategories, pluginTypeLabel } from '@/extensionCatalog'
import { configuredMenus, hasDevelopmentMenu, managementRoleFor as resolveManagementRole, menuDifference, permissionsForRole, portalMenus, resourceMenus,
  roleMenuGroups, type ManagementPermission, type OrganizationRole, type RoleTransfer } from './organizationRoles'
import { makeId, nowIso, usePlatformStore, type Assistant, type Employee, type Resource, type User, type Workbench } from './platform'
import { isAssetDiscoverable, resourceApplicationsEnabled } from '@/assetAccess'
import { isContentResource } from '@/resourceAvailability'
import { knowledgeDocumentsFor, hasKnowledgeContent, type KnowledgeDocument } from '@/assetDetailContent'
import { departmentPaths, planDepartmentImport, planUserImport, type OrganizationImportKind, type OrganizationImportPlan } from '@/organizationImport'
import type { ImportSheetRow } from '@/importWorkbook'
import {
  activeCapabilityVersion, activeConfiguration, capabilityConnectionId, capabilityVersions, captureCapabilityVersion,
  organizationRoleLabels, pluginManifest, pluginPackageFeatureIds, type AdminPlugin, type AdminChange, type AdminConnection, type OrganizationDepartment, type OrganizationGroup,
} from './organizationAdminData'

export type { AdminChange, AdminConnection } from './organizationAdminData'

export type KnowledgeLibraryDraft = Pick<Resource, 'name' | 'description'> & { documents: KnowledgeDocument[] }

export interface AdminCapability {
  id: string
  name: string
  type: '组织助理' | 'AI 员工' | '工作台' | Resource['type']
  description: string
  enabled: boolean
  ready: boolean
  issues: string[]
  memberIds: string[]
  pairedId?: string
  maintainerId?: string
  configuratorIds: string[]
  publisherIds: string[]
  connectionId?: string
  dependencyIds: string[]
  version?: string
  availableVersions: string[]
  usage?: { label: string; value: string; detail?: string }
}

type GroupDraft = Pick<OrganizationGroup, 'name' | 'description' | 'memberIds' | 'enabled'>

export interface GroupAccessImpact {
  id: string
  name: string
  added: string[]
  removed: string[]
  retained: string[]
}

export function capabilityResponsibilities(capability: AdminCapability, memberId: string) {
  if (capability.type === '工作台') return ''
  return [
    capability.maintainerId === memberId && (capability.type === 'AI 员工' ? '主要负责人' : '维护负责人'),
    capability.configuratorIds.includes(memberId) && '共同负责人',
    capability.publisherIds.includes(memberId) && '版本发布',
  ].filter(Boolean).join(' · ')
}

type Target =
  | { kind: 'assistant'; item: Assistant }
  | { kind: 'employee'; item: Employee }
  | { kind: 'workbench'; item: Workbench }
  | { kind: 'resource'; item: Resource }

type MemberProfileDraft = Pick<User, 'name' | 'loginName' | 'mobile' | 'email' | 'status'>
type MemberEditDraft = MemberProfileDraft & { roleId: string; departmentId?: string; groupIds?: string[] }
type NewMemberDraft = MemberEditDraft & { departmentId: string }
type DepartmentDraft = Omit<OrganizationDepartment, 'id'>
type ConnectionDraft = Pick<AdminConnection, 'name' | 'description' | 'type' | 'endpoint' | 'modelProvider' | 'modelProtocol' | 'mcpConfig'>
  & { credentialMode?: AdminConnection['credentialMode']; credentialValue?: string; credentialMemberId?: string }


function versionsOf(target: Target) {
  if (target.kind === 'workbench') return []
  return capabilityVersions(target.item, target.kind === 'employee' && target.item.status === 'draft')
}

function currentVersion(target: Target) {
  if (target.kind === 'workbench') return undefined
  return activeCapabilityVersion(target.item, target.kind === 'employee' && target.item.status === 'draft')
}

function isEnabled(target: Target) {
  switch (target.kind) {
    case 'assistant': return !target.item.suspended
    case 'employee': return target.item.status === 'published'
    case 'workbench': return target.item.status === 'active'
    case 'resource': return target.item.status === '可用'
  }
}

function targetType(target: Target): AdminCapability['type'] {
  switch (target.kind) {
    case 'assistant': return '组织助理'
    case 'employee': return 'AI 员工'
    case 'workbench': return '工作台'
    case 'resource': return target.item.type
  }
}

function connectionType(target: Target): AdminConnection['type'] | undefined {
  const type = targetType(target)
  if (type === '模型' || type === 'MCP') return type
  if (type === '工作台') return '业务系统'
  if (type === '工具' || type === '可调用服务') return '业务 API'
}

function maintainerOf(target: Target) {
  return target.kind === 'employee' ? target.item.ownerId : target.item.maintainerId
}

function configuresEmployee(employee: Employee, memberId: string) {
  return employee.ownerId === memberId || !!employee.configuratorIds?.includes(memberId)
}

function employeeMaintenancePermissions(employee: Employee, memberId: string) {
  return {
    canConfigure: configuresEmployee(employee, memberId),
    canPublish: employee.publisherIds?.includes(memberId) ?? false,
  }
}

function sameIds(left: string[], right: string[]) {
  return left.length === right.length && right.every(id => left.includes(id))
}

export const useOrganizationAdminStore = defineStore('organization-admin', () => {
  const platform = usePlatformStore()
  const roles = computed(() => platform.organizationRoles)
  const isAdmin = computed(() => platform.currentUser.role === 'admin' && platform.currentUser.status !== 'disabled')
  const appearance = shallowRef<Readonly<OrganizationAppearance>>(defaultAppearance)
  function applyAppearance(next: OrganizationAppearance) {
    if (!isAdmin.value || !validAppearance(next)) return false
    appearance.value = { ...next, name: next.name.trim() }
    return true
  }

  const menuGroups = computed(() => roleMenuGroups(platform.agentDirectories))
  const menuIds = computed(() => menuGroups.value.flatMap(group => group.menus.map(item => item.id)))
  const accessibleDirectories = computed(() => platform.agentDirectories.filter(item => hasManagementPermission(platform.currentUser, item.id)))
  const canManageUsers = computed(() => hasManagementPermission(platform.currentUser, 'members'))
  const canManageRoles = computed(() => hasManagementPermission(platform.currentUser, 'roles'))
  const canManageGroups = computed(() => hasManagementPermission(platform.currentUser, 'groups'))
  const canOpenDevelopment = computed(() => {
    const role = managementRoleFor(platform.currentUser)
    return platform.currentUser.status !== 'disabled' && !!role?.enabled && hasDevelopmentMenu(role)
  })
  const portalHome = computed(() => canOpenDevelopment.value ? portalMenus.development.home : portalMenus.work.home)
  const enabledRoles = computed(() => roles.value.filter(role => role.enabled && role.kind === 'management' && role.systemRole))
  const selectableUserRoles = computed(() => enabledRoles.value.filter(role => isAdmin.value || (role.builtin && role.systemRole === 'member')))
  const canViewRuns = computed(() => hasManagementPermission(platform.currentUser, 'runs'))
  const canManagePlatform = computed(() => hasManagementPermission(platform.currentUser, 'platform'))
  const canViewCapabilities = computed(() => resourceMenus.some(item => hasManagementPermission(platform.currentUser, item.id)))
  const plugins = computed(() => platform.organizationPlugins)
  const nodes = computed(() => capabilityNodes(platform))
  const departments = computed(() => platform.organizationDepartments)
  const pathsByDepartment = computed(() => departmentPaths(departments.value))
  function departmentPath(id?: string) {
    return id ? pathsByDepartment.value.get(id) : undefined
  }
  const canOpenAdmin = computed(() => canViewCapabilities.value || canViewRuns.value || canManagePlatform.value || platform.canManageAssets || accessibleDirectories.value.length > 0
    || canManageUsers.value || canManageRoles.value || canManageGroups.value)
  const visibleDepartments = computed(() => canManageUsers.value || canManageGroups.value ? departments.value : [])
  const visibleMembers = computed(() => canManageUsers.value || canManageGroups.value ? platform.users : [])
  const ordinaryMemberRole = computed(() => selectableUserRoles.value.find(role => role.builtin && role.systemRole === 'member'))
  const canImportUsers = computed(() => canManageUsers.value && !!ordinaryMemberRole.value && visibleDepartments.value.length > 0)
  const myEmployeeMaintenance = computed(() => {
    const permissions = new Map<string, ReturnType<typeof employeeMaintenancePermissions>>()
    for (const employee of platform.employees) {
      const grant = employeeMaintenancePermissions(employee, platform.currentUser.id)
      if (grant.canConfigure || grant.canPublish) permissions.set(employee.id, grant)
    }
    return permissions
  })
  const targets = computed<Target[]>(() => [
    ...platform.assistants.filter(item => item.scope === 'organization').map(item => ({ kind: 'assistant' as const, item })),
    ...platform.employees.map(item => ({ kind: 'employee' as const, item })),
    ...platform.workbenches.map(item => ({ kind: 'workbench' as const, item })),
    ...platform.resources.filter(item => item.scope === 'organization').map(item => ({ kind: 'resource' as const, item })),
  ])
  const usage = useAdminUsageStore()
  usage.seed(platform.users, platform.assistants.filter(item => item.scope === 'organization').map(item => activeConfiguration(item)),
    platform.workbenches.filter(item => item.status === 'active'),
    platform.resources.filter(item => item.type === '模型' && item.scope === 'organization').map(item => item.id))
  const connections = computed(() => platform.organizationConnections)
  const changes = computed(() => platform.organizationChanges)
  const userGroups = computed(() => canManageGroups.value ? platform.organizationGroups : [])

  for (const change of changes.value.filter(item => !item.targetId)) {
    const capability = targets.value.find(({ item }) => item.name === change.target)
    const connection = connections.value.find(item => item.name === change.target)
    if (capability) Object.assign(change, { targetId: capability.item.id, targetType: 'capability' })
    if (connection) Object.assign(change, { targetId: connection.id, targetType: 'connection' })
  }

  // Existing explicit grants become the baseline; role assignments retain their own sources.
  for (const member of platform.users) {
    platform.organizationDirectGrants[member.id] ??= targets.value
      .filter(({ item }) => item.allowedUserIds?.includes(member.id)).map(({ item }) => item.id)
  }

  function directCapabilityIds(memberId: string) {
    return platform.organizationDirectGrants[memberId] ?? []
  }

  function managementRoleFor(member: User) {
    return resolveManagementRole(member, roles.value, platform.organizationRoleAssignments)
  }

  function hasManagementPermission(member: User, permission: ManagementPermission) {
    return platform.hasAdminPermission(member, permission)
  }

  function memberRoles(memberId: string) {
    const member = platform.users.find(user => user.id === memberId)
    const assigned = platform.organizationRoleAssignments.filter(item => item.memberId === memberId)
    const management = member && managementRoleFor(member)
    return [...(management ? [management] : []), ...roles.value.filter(role => role.kind === 'business'
      && assigned.some(item => item.roleId === role.id))]
  }

  function roleMembers(id: string) {
    if (!canManageRoles.value) return []
    return platform.users.filter(member => memberRoles(member.id).some(role => role.id === id))
  }

  function canEditRole(role: OrganizationRole) {
    if (!canManageRoles.value || role.builtin) return false
    if (role.kind === 'business') return isAdmin.value
    return managementRoleFor(platform.currentUser)?.id !== role.id
  }

  function roleTransferTargets(sourceId: string) {
    if (!canManageRoles.value) return []
    return enabledRoles.value.filter(role => role.id !== sourceId && (isAdmin.value || role.systemRole !== 'admin'))
  }

  function grantSources(memberId: string, capabilityId: string) {
    return platform.capabilityGrantSources(capabilityId, memberId)
  }

  function reconcileMemberAccess(memberId: string) {
    const effective = new Set(directCapabilityIds(memberId))
    for (const assignment of platform.organizationRoleAssignments.filter(item => item.memberId === memberId)) {
      if (roles.value.some(role => role.id === assignment.roleId && role.enabled && role.kind === 'business')) {
        assignment.capabilityIds.forEach(id => effective.add(id))
      }
    }
    for (const { item } of targets.value) {
      const previous = item.allowedUserIds ?? []
      if (effective.has(item.id) !== previous.includes(memberId)) {
        item.allowedUserIds = effective.has(item.id) ? [...previous, memberId] : previous.filter(id => id !== memberId)
      }
    }
  }

  function saveRole(draft: Pick<OrganizationRole, 'name' | 'description' | 'kind' | 'systemRole' | 'capabilityIds' | 'managementPermissions' | 'developmentAccess'>, id?: string) {
    const current = roles.value.find(role => role.id === id)
    if (!canManageRoles.value || (id && (!current || !canEditRole(current)))) return false
    const developmentAccess = draft.kind === 'management' && draft.developmentAccess === true
    const hasMenu = developmentAccess || !!draft.managementPermissions?.length
    if (!isAdmin.value && (draft.kind !== 'management' || !hasMenu)) return false
    const name = draft.name.trim()
    const systemRole = draft.managementPermissions || developmentAccess ? current?.systemRole ?? 'member' : draft.systemRole
    const allowed = new Set<ManagementPermission>()
    const previousPermissions = current ? permissionsForRole(current) : []
    for (const legacy of ['catalog', 'runs'] as const) {
      if (isAdmin.value || previousPermissions.includes(legacy)) allowed.add(legacy)
    }
    for (const group of menuGroups.value) {
      for (const menu of group.menus) {
        if (!menu.paused || previousPermissions.includes(menu.id)) allowed.add(menu.id)
      }
    }
    if (!name
      || roles.value.some(role => role.id !== id && role.name === name)
      || (current && current.kind !== draft.kind)
      || (draft.kind === 'management' && !['member', 'operator', 'platform-operator'].includes(systemRole ?? ''))
      || (draft.kind === 'management' && !hasMenu && systemRole === 'member')
      || draft.managementPermissions?.some(permission => !allowed.has(permission))
      || draft.capabilityIds.some(capabilityId => !findTarget(capabilityId))) return false
    const values = { name, description: draft.description.trim(), kind: draft.kind,
      systemRole: draft.kind === 'management' ? systemRole : undefined,
      developmentAccess,
      managementPermissions: draft.kind === 'management' && systemRole !== 'admin' && draft.managementPermissions
        ? [...new Set(draft.managementPermissions)] : undefined,
      capabilityIds: draft.kind === 'business' ? [...new Set(draft.capabilityIds)] : [] }
    if (current) {
      const before = current.name + ' · ' + (current.description || '无描述')
      const previous = configuredMenus(current, menuGroups.value)
      // Management presets cannot change while assigned to members.
      if (current.systemRole !== values.systemRole && platform.organizationRoleAssignments.some(item => item.roleId === current.id)) return false
      Object.assign(current, values, { version: current.version + 1 })
      const { added, removed } = menuDifference(previous, configuredMenus(current, menuGroups.value))
      const target = { id: current.id, name, type: 'role' as const }
      const after = name + ' · ' + (current.description || '无描述')
      if (before !== after || current.kind === 'business') record('更新角色', target, before, after)
      if (added.length || removed.length) record('调整菜单权限', target, removed.join('、'), added.join('、'))
    } else {
      const role = { ...values, id: makeId('role'), enabled: true, version: 1 }
      roles.value.push(role)
      const summary = draft.kind === 'business' ? values.capabilityIds.length + ' 项使用权限'
        : configuredMenus(role, menuGroups.value).map(item => item.name).join('、')
      record('新建角色', { id: role.id, name, type: 'role' }, '无', summary)
    }
    return true
  }

  function setRoleEnabled(id: string, enabled: boolean, transfer?: RoleTransfer) {
    return changeRoleState(id, enabled ? 'enable' : 'disable', transfer)
  }

  function deleteRole(id: string, version: number, transfer?: RoleTransfer) {
    return changeRoleState(id, 'delete', transfer, version)
  }

  function changeRoleState(id: string, action: 'enable' | 'disable' | 'delete', transfer?: RoleTransfer, version?: number) {
    const index = roles.value.findIndex(item => item.id === id)
    const role = roles.value[index]
    const deleting = action === 'delete'
    const enabled = action === 'enable'
    if (!role || !canEditRole(role)) return false
    if (deleting ? role.kind !== 'management' || version !== role.version : role.enabled === enabled) return false
    const members = role.kind === 'management' ? roleMembers(id) : []
    const source = { id: role.id, name: role.name, type: 'role' as const }
    if (members.length || transfer) {
      const target = roleTransferTargets(id).find(item => item.id === transfer?.targetId)
      if (!transfer || enabled || !members.length || !target?.systemRole
        || transfer.sourceVersion !== role.version || transfer.targetVersion !== target.version
        || transfer.memberIds.length !== members.length || transfer.menuIds.length !== menuIds.value.length
        || menuIds.value.some(menu => !transfer.menuIds.includes(menu))
        || members.some(member => member.id === platform.currentUser.id || !transfer.memberIds.includes(member.id))) return false

      // Validate the entire handover before changing any user. Portal and historical resource grants stay intact.
      for (const member of members) {
        member.role = target.systemRole
        member.roleAssignedAt = nowIso()
        saveMemberRoleAssignment(member.id, target)
        record('移交用户角色', { id: member.id, name: member.name, type: 'member' }, role.name, target.name)
      }
      const names = members.map(member => member.name).join('、')
      record('接收用户', { id: target.id, name: target.name, type: 'role' }, role.name, names)
      record(deleting ? '移交用户并删除角色' : '移交用户并停用', source, names, target.name)
    } else if (deleting) {
      record('删除角色', source, role.name, '已删除')
    } else {
      record(enabled ? '启用角色' : '停用角色', source, enabled ? '已停用' : '已启用', enabled ? '已启用' : '已停用')
    }
    if (deleting) {
      platform.organizationRoleAssignments = platform.organizationRoleAssignments.filter(item => item.roleId !== id)
      roles.value.splice(index, 1)
      return true
    }
    role.enabled = enabled
    role.version++
    if (role.kind === 'business') platform.users.forEach(member => reconcileMemberAccess(member.id))
    return true
  }

  function capabilityIssues(id: string, memberId?: string) {
    return dependencyIssues(id, nodes.value, connections.value, plugins.value, memberId)
  }

  function readyToEnable(target: Target) {
    if (target.kind === 'resource' && isContentResource(target.item.type)) {
      return (target.item.type !== '知识' || hasKnowledgeContent(target.item)) && !capabilityIssues(target.item.id).length
    }
    return (target.kind === 'workbench' || target.kind === 'assistant' || versionsOf(target).length > 0
      || (target.kind === 'resource' && target.item.type === '工具' && !!target.item.deployment))
      && capabilityIssues(target.item.id).length === 0
  }

  const capabilities = computed<AdminCapability[]>(() => targets.value.map(target => {
    const { id, allowedUserIds, publisherIds } = target.item
    const configuration = target.kind === 'assistant' || target.kind === 'employee'
      ? activeConfiguration(target.item)
      : target.kind === 'resource' ? activeConfiguration({ ...target.item, instructions: '', resourceIds: target.item.dependencyIds ?? [] }) : undefined
    const activity = filterUsage(usage.records, { period: '7d', ...(targetType(target) === '模型' ? { model: id } : { target: id }) }, platform.users)
    return {
      id,
      name: configuration?.name ?? target.item.name,
      description: configuration?.description ?? target.item.description,
      type: targetType(target),
      enabled: isEnabled(target),
      ready: readyToEnable(target),
      issues: capabilityIssues(id),
      memberIds: target.kind !== 'employee' ? platform.capabilityMemberIds(id, allowedUserIds) : allowedUserIds ?? [],
      pairedId: pairedTarget(target)?.item.id,
      maintainerId: target.kind === 'workbench' ? undefined : maintainerOf(target) || undefined,
      configuratorIds: target.kind === 'employee' ? target.item.configuratorIds ?? [] : [],
      publisherIds: target.kind === 'workbench' ? [] : publisherIds ?? [],
      connectionId: capabilityConnectionId(target.item),
      dependencyIds: configuration?.resourceIds ?? target.item.dependencyIds ?? [],
      version: currentVersion(target),
      availableVersions: versionsOf(target),
      usage: activity.length ? { value: String(activity.length), label: targetType(target) === '模型' ? '模型请求' : '运行记录', detail: `${new Set(activity.map(item => item.userId)).size} 位成员 · ${activity.reduce((sum, item) => sum + item.inputTokens + item.outputTokens, 0).toLocaleString('zh-CN')} Token` } : undefined,
    }
  }))

  function findTarget(id: string) {
    return targets.value.find(target => target.item.id === id)
  }

  function canAssignGroups(id: string) {
    const kind = findTarget(id)?.kind
    return isAdmin.value && (kind === 'assistant' || kind === 'workbench') && !platform.needsAuthorizationUpgrade(id)
  }

  function previewGroupAccess(id: string, nextGroups: OrganizationGroup[], affectedIds: string[]): GroupAccessImpact | undefined {
    const target = platform.sharingTarget(id)
    if (!canManageGroups.value || !target) return
    const before = new Set(platform.capabilityMemberIds(id, target.direct))
    const after = new Set(platform.capabilityMemberIds(id, target.direct, nextGroups))
    const affected = platform.users.filter(user => user.status !== 'disabled' && affectedIds.includes(user.id)).map(user => user.id)
    return { id, name: target.item.name,
      added: affected.filter(member => after.has(member) && !before.has(member)),
      removed: affected.filter(member => before.has(member) && !after.has(member)),
      retained: affected.filter(member => before.has(member) && after.has(member)),
    }
  }

  function previewGroupUpdate(id: string, draft: Pick<GroupDraft, 'memberIds' | 'enabled'>) {
    const group = userGroups.value.find(item => item.id === id)
    if (!group) return []
    const nextGroups = userGroups.value.map(item => item.id === id ? { ...item, ...draft } : item)
    const affectedIds = group.enabled !== draft.enabled ? [...group.memberIds, ...draft.memberIds]
      : [...group.memberIds.filter(member => !draft.memberIds.includes(member)), ...draft.memberIds.filter(member => !group.memberIds.includes(member))]
    return group.capabilityIds.flatMap(capabilityId => {
      const impact = previewGroupAccess(capabilityId, nextGroups, affectedIds)
      return impact && affectedIds.length ? [impact] : []
    })
  }

  function groupSummary(group: OrganizationGroup) {
    return `${group.name} · ${group.enabled ? '已启用' : '已停用'} · 成员：${memberLabel(group.memberIds)}${group.description ? ` · ${group.description}` : ''}`
  }

  function saveGroup(draft: GroupDraft, id?: string, disableDecision?: GroupDecision) {
    const name = draft.name.trim()
    const description = draft.description.trim()
    const current = userGroups.value.find(item => item.id === id)
    const memberIds = [...new Set(draft.memberIds)]
    if (!canManageGroups.value || (id && !current) || !name || name.length > 60 || description.length > 240
      || userGroups.value.some(item => item.id !== id && item.name.toLowerCase() === name.toLowerCase())
      || !knownMembers(memberIds) || memberIds.some(member => !current?.memberIds.includes(member)
        && platform.users.find(user => user.id === member)?.status === 'disabled')) return
    // 校验全部通过后，先按原名单处理停用授权，再写入本次编辑的资料和成员。
    if (disableDecision && (!current || draft.enabled || !platform.applyGroupAction(current.id, 'disable', disableDecision))) return
    const before = current ? groupSummary(current) : '无'
    const next = { id: current?.id ?? makeId('group'), name, description, enabled: draft.enabled, memberIds, capabilityIds: current?.capabilityIds ?? [] }
    const relatedIds = [...new Set([...next.capabilityIds, ...(current?.memberIds ?? []), ...memberIds])]
    const action = !current ? '新建用户分组' : current.enabled !== next.enabled ? next.enabled ? '启用用户分组' : '停用用户分组' : '更新用户分组'
    if (current) Object.assign(current, next)
    else platform.organizationGroups.unshift(next)
    const after = groupSummary(next)
    if (before !== after) record(action, { id: next.id, name, type: 'group' }, before, after, relatedIds)
    return next.id
  }

  function groupsForCapability(id: string) {
    return userGroups.value.filter(group => group.capabilityIds.includes(id))
  }

  function previewCapabilityGroups(id: string, groupIds: string[]) {
    if (!canAssignGroups(id)) return
    const changed = userGroups.value.filter(group => groupIds.includes(group.id) !== group.capabilityIds.includes(id))
    const nextGroups = userGroups.value.map(group => ({ ...group, capabilityIds: groupIds.includes(group.id)
      ? [...new Set([...group.capabilityIds, id])] : group.capabilityIds.filter(value => value !== id) }))
    return previewGroupAccess(id, nextGroups, changed.flatMap(group => group.memberIds))
  }

  function setCapabilityGroups(id: string, groupIds: string[]) {
    if (!canAssignGroups(id) || groupIds.some(groupId => !userGroups.value.some(group => group.id === groupId))) return false
    if (platform.organizationResourceIssues(id).length
      && userGroups.value.some(group => groupIds.includes(group.id) && !group.capabilityIds.includes(id))) return false
    const name = capabilities.value.find(item => item.id === id)!.name
    for (const group of userGroups.value) {
      const previous = group.capabilityIds.includes(id)
      const next = groupIds.includes(group.id)
      if (next === previous) continue
      group.capabilityIds = next ? [...group.capabilityIds, id] : group.capabilityIds.filter(value => value !== id)
      record(next ? '向分组分配使用权' : '收回分组使用权', { id: group.id, name: group.name, type: 'group' },
        previous ? name : '无', next ? name : '无', [id, ...group.memberIds])
    }
    return true
  }

  function canManageMember(member: User) {
    const role = managementRoleFor(member)
    return isAdmin.value || (canManageUsers.value && member.role === 'member' && !!role?.builtin)
  }

  function canDeleteMember(member: User) {
    return member.id !== platform.currentUser.id && canManageMember(member)
  }

  function canEditMemberRole(member: User) {
    return isAdmin.value && member.id !== platform.currentUser.id
  }

  function canAssignCapability(id: string) {
    return isAdmin.value || platform.canDistributeResource(id)
  }

  function canEditCapabilityMembers(id: string) {
    return !!findTarget(id) && canAssignCapability(id)
  }

  function pairedTarget(target: Target) {
    if (target.kind === 'workbench') {
      const assistantId = target.item.pairedAssistantId
      return assistantId ? targets.value.find(item => item.kind === 'assistant' && item.item.id === assistantId) : undefined
    }
    if (target.kind === 'assistant') {
      return targets.value.find(item => item.kind === 'workbench' && item.item.pairedAssistantId === target.item.id)
    }
  }

  function canConfigureCapability(id: string) {
    const target = findTarget(id)
    if (!target) return false
    if (target.kind === 'assistant' || (target.kind === 'resource' && ['技能', '模型', '知识'].includes(target.item.type))) {
      return platform.canEditResourceConfiguration(id)
    }
    if (target.kind === 'workbench') return isAdmin.value
    const memberId = platform.currentUser.id
    return isAdmin.value || (target.kind === 'employee'
      ? configuresEmployee(target.item, memberId)
      : maintainerOf(target) === memberId)
  }

  function canPublishCapability(id: string) {
    const target = findTarget(id)
    if (target?.kind === 'workbench') return false
    return !!target && (isAdmin.value || !!target.item.publisherIds?.includes(platform.currentUser.id))
  }

  function employeeResponsibles(id: string) {
    const employee = platform.employees.find(item => item.id === id)
    if (!employee) return []
    return platform.users.filter(member => member.status !== 'disabled')
      .map(member => ({
        id: member.id,
        name: member.name,
        ...employeeMaintenancePermissions(employee, member.id),
      }))
      .filter(member => member.canConfigure || member.canPublish)
  }

  function captureBaseline(target: Target) {
    if (target.kind === 'assistant' || target.kind === 'employee') {
      for (const version of versionsOf(target)) captureCapabilityVersion(target.item, version)
    } else if (target.kind === 'resource') {
      target.item.versionSnapshots ??= {}
      for (const version of versionsOf(target)) target.item.versionSnapshots[version] ??= { name: target.item.name, description: target.item.description, instructions: '', resourceIds: [...(target.item.dependencyIds ?? [])] }
    }
  }

  function prepareCapabilityEdit(id: string) {
    const target = findTarget(id)
    if (!target || !canConfigureCapability(id)) return false
    captureBaseline(target)
    return true
  }

  function record(action: string, target: string | { id: string; name: string; type: NonNullable<AdminChange['targetType']> }, before: string, after: string, relatedIds: string[] = []) {
    const object = typeof target === 'string' ? [
      ...platform.users.map(item => ({ ...item, type: 'member' as const })),
      ...roles.value.map(item => ({ ...item, type: 'role' as const })),
      ...targets.value.map(({ item }) => ({ ...item, type: 'capability' as const })),
      ...connections.value.map(item => ({ ...item, type: 'connection' as const })),
      ...plugins.value.map(item => ({ ...item, type: 'plugin' as const })),
      ...departments.value.map(item => ({ ...item, type: 'department' as const })),
    ].find(item => item.name === target) : target
    const label = typeof target === 'string' ? target : target.name
    const entry: AdminChange = {
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name, action, target: label, before, after, targetId: object?.id, targetType: object?.type, relatedIds,
    }
    platform.organizationChanges.unshift(entry)
  }

  function memberLabel(ids: string[]) {
    return ids.map(id => platform.users.find(user => user.id === id)?.name ?? id).join('、') || '无'
  }

  function knownMembers(ids: string[]) {
    return ids.every(id => platform.users.some(user => user.id === id))
  }

  function updateCapabilityMembers(target: Target, next: string[]) {
    const previous = platform.users.filter(member => directCapabilityIds(member.id).includes(target.item.id)).map(member => member.id)
    if (target.item.grants !== undefined) {
      const grants = platform.resourceAssignments(target.item.id)
      const members = grants.filter(grant => grant.subject === 'member')
      const desired = new Set(next)
      const before = new Set(previous)
      const kept = grants.filter(grant => grant.subject !== 'member' || !before.has(grant.id) || desired.has(grant.id))
      for (const id of desired) {
        if (!members.some(grant => grant.id === id)) kept.push({ subject: 'member', id, permission: 'use' })
      }
      target.item.grants = kept
    }
    if (!sameIds(previous, next)) {
      for (const member of platform.users) {
        if (previous.includes(member.id) === next.includes(member.id)) continue
        const direct = directCapabilityIds(member.id)
        platform.organizationDirectGrants[member.id] = next.includes(member.id)
          ? [...new Set([...direct, target.item.id])] : direct.filter(id => id !== target.item.id)
        reconcileMemberAccess(member.id)
      }
      record('分配使用权', { id: target.item.id, name: target.item.name, type: 'capability' }, memberLabel(previous), memberLabel(next), [...new Set([...previous, ...next])])
    }
  }

  function setCapabilityMembers(id: string, memberIds: string[], includePaired = false) {
    const target = findTarget(id)
    if (!target || !canEditCapabilityMembers(id) || platform.needsAuthorizationUpgrade(id)) return false
    const previous = platform.users.filter(member => directCapabilityIds(member.id).includes(target.item.id)).map(member => member.id)
    const editable = platform.users
    const editableIds = new Set(editable.map(member => member.id))
    if (memberIds.some(memberId => !editableIds.has(memberId))) return false
    const added = memberIds.filter(memberId => !previous.includes(memberId))
    if (added.length && platform.organizationResourceIssues(id).length) return false
    if (editable.some(member => member.status === 'disabled' && added.includes(member.id))) return false
    const counterpart = includePaired && added.length ? pairedTarget(target) : undefined
    if (counterpart && (!canEditCapabilityMembers(counterpart.item.id) || platform.needsAuthorizationUpgrade(counterpart.item.id))) return false
    if (counterpart && platform.organizationResourceIssues(counterpart.item.id).length
      && added.some(memberId => !directCapabilityIds(memberId).includes(counterpart.item.id))) return false

    const next = [...new Set([...previous.filter(memberId => !editableIds.has(memberId)), ...memberIds])]
    updateCapabilityMembers(target, next)
    if (counterpart) {
      const pairedDirect = platform.users.filter(member => directCapabilityIds(member.id).includes(counterpart.item.id)).map(member => member.id)
      updateCapabilityMembers(counterpart, [...new Set([...pairedDirect, ...added])])
    }
    return true
  }

  function setCapabilityDiscoverable(id: string, discoverable: boolean) {
    const target = findTarget(id)
    if (!resourceApplicationsEnabled || !isAdmin.value || !target || (target.kind !== 'resource'
      && (target.kind !== 'workbench' || !platform.workbenchCatalogItems.some(item => item.id === id)))) return false
    if (target.kind === 'resource' && (target.item.type === '工具' || target.item.type === '模型')) return false
    const previous = isAssetDiscoverable(target.item)
    target.item.discoverable = discoverable
    if (previous !== discoverable) {
      record('调整开放申请', { id, name: target.item.name, type: 'capability' }, previous ? '已开放' : '未开放', discoverable ? '已开放' : '未开放')
    }
    return true
  }

  function setCapabilityPair(id: string, pairedId: string) {
    const target = findTarget(id)
    if (!isAdmin.value || (target?.kind !== 'workbench' && target?.kind !== 'assistant')) return false

    const previous = pairedTarget(target)
    if (!pairedId) {
      const workbench = target.kind === 'workbench' ? target : previous
      if (workbench?.kind === 'workbench' && workbench.item.pairedAssistantId) {
        const previousLabel = previous?.item.name ?? workbench.item.pairedAssistantId
        workbench.item.pairedAssistantId = null
        record('调整配套关系', { id: target.item.id, name: target.item.name, type: 'capability' }, previousLabel, '无')
      }
      return true
    }

    if (previous?.item.id === pairedId) return true
    const next = findTarget(pairedId)
    if (!next || pairedTarget(next)) return false
    const workbench = target.kind === 'workbench' ? target : next
    const assistant = target.kind === 'assistant' ? target : next
    if (workbench.kind !== 'workbench' || assistant.kind !== 'assistant') return false

    if (target.kind === 'assistant' && previous?.kind === 'workbench') previous.item.pairedAssistantId = null
    workbench.item.pairedAssistantId = assistant.item.id
    record('调整配套关系', { id: target.item.id, name: target.item.name, type: 'capability' }, previous?.item.name ?? '无', next.item.name)
    return true
  }

  function canSetMemberCapabilities(memberId: string, capabilityIds: string[]) {
    const member = platform.users.find(user => user.id === memberId)
    if (!member || !canManageMember(member) || capabilityIds.some(id => !findTarget(id))) return false
    const previous = directCapabilityIds(memberId)
    if (capabilityIds.some(id => !previous.includes(id) && platform.organizationResourceIssues(id).length)) return false
    const requested = new Set(capabilityIds)
    return targets.value.every(({ item }) =>
      previous.includes(item.id) === requested.has(item.id) || (canAssignCapability(item.id) && !platform.needsAuthorizationUpgrade(item.id)))
  }

  function applyMemberCapabilities(memberId: string, capabilityIds: string[]) {
    const previous = directCapabilityIds(memberId)
    // The ledger and explicit grants must agree before an approval is recorded as successful.
    for (const target of targets.value) {
      if (target.item.grants === undefined || previous.includes(target.item.id) === capabilityIds.includes(target.item.id)) continue
      const grants = target.item.grants.filter(grant => grant.subject !== 'member' || grant.id !== memberId)
      if (capabilityIds.includes(target.item.id)) grants.push({ subject: 'member', id: memberId, permission: 'use' })
      target.item.grants = grants
    }
    platform.organizationDirectGrants[memberId] = [...new Set(capabilityIds)]
    reconcileMemberAccess(memberId)
    const names = (ids: string[]) => capabilities.value.filter(item => ids.includes(item.id)).map(item => item.name).join('、') || '无'
    if (!sameIds(previous, capabilityIds)) record('分配使用权', { id: memberId, name: memberLabel([memberId]), type: 'member' }, names(previous), names(capabilityIds), [...new Set([...previous, ...capabilityIds])])
  }

  function setMembersCapabilities(updates: { memberId: string; capabilityIds: string[] }[]) {
    if (!updates.every(({ memberId, capabilityIds }) => canSetMemberCapabilities(memberId, capabilityIds))) return false
    for (const { memberId, capabilityIds } of updates) applyMemberCapabilities(memberId, capabilityIds)
    return true
  }

  function setCapabilityMaintainer(id: string, memberId: string) {
    const target = findTarget(id)
    if (!isAdmin.value || !target || target.kind === 'workbench' || (memberId && !platform.users.some(member => member.id === memberId && member.status !== 'disabled'))) return false
    const previous = maintainerOf(target) ?? ''
    if (previous === memberId) return true
    if (target.kind === 'employee') {
      target.item.ownerId = memberId
      if (target.item.configuratorIds?.includes(memberId)) {
        target.item.configuratorIds = target.item.configuratorIds.filter(id => id !== memberId)
      }
    } else target.item.maintainerId = memberId || undefined
    record('调整负责人', { id: target.item.id, name: target.item.name, type: 'capability' }, memberLabel(previous ? [previous] : []), memberLabel(memberId ? [memberId] : []), [previous, memberId].filter(Boolean))
    return true
  }

  function setEmployeeConfigurators(id: string, memberIds: string[]) {
    const target = findTarget(id)
    if (!isAdmin.value || target?.kind !== 'employee') return false
    const previous = target.item.configuratorIds ?? []
    const next = [...new Set(memberIds)].filter(memberId => memberId !== target.item.ownerId)
    const enabledMembers = new Set(platform.users.filter(member => member.status !== 'disabled').map(member => member.id))
    if (next.some(memberId => !enabledMembers.has(memberId) && !previous.includes(memberId))) return false
    if (!sameIds(previous, next)) {
      target.item.configuratorIds = next
      record('调整共同负责人', { id: target.item.id, name: target.item.name, type: 'capability' }, memberLabel(previous), memberLabel(next), [...new Set([...previous, ...next])])
    }
    return true
  }

  function setCapabilityPublishers(id: string, memberIds: string[]) {
    const target = findTarget(id)
    const next = [...new Set(memberIds)]
    if (!isAdmin.value || !target || target.kind === 'workbench' || !knownMembers(next)) return false
    const previous = target.item.publisherIds ?? []
    if (next.some(id => !previous.includes(id) && !platform.users.some(member => member.id === id && member.status !== 'disabled'))) return false
    if (!sameIds(previous, next)) {
      target.item.publisherIds = next
      record('调整发布权', { id: target.item.id, name: target.item.name, type: 'capability' }, memberLabel(previous), memberLabel(next), [...new Set([...previous, ...next])])
    }
    return true
  }

  function setCapabilityPersonnel(id: string, draft: {
    memberIds: string[]; maintainerId: string; configuratorIds: string[]; publisherIds: string[]; includePair: boolean
  }) {
    const target = findTarget(id)
    if (!isAdmin.value || !target || !knownMembers(draft.memberIds)) return false
    if (target.kind === 'workbench' && (draft.maintainerId || draft.configuratorIds.length || draft.publisherIds.length)) return false
    const active = new Set(platform.users.filter(member => member.status !== 'disabled').map(member => member.id))
    const direct = platform.users.filter(member => directCapabilityIds(member.id).includes(id)).map(member => member.id)
    const previousOwner = target.kind === 'workbench' ? '' : maintainerOf(target) ?? ''
    const previousConfigurators = target.kind === 'employee' ? target.item.configuratorIds ?? [] : []
    const previousPublishers = target.kind === 'workbench' ? [] : target.item.publisherIds ?? []
    if (draft.memberIds.some(member => !direct.includes(member) && !active.has(member))
      || draft.maintainerId !== previousOwner && !!draft.maintainerId && !active.has(draft.maintainerId)
      || draft.configuratorIds.some(member => !previousConfigurators.includes(member) && !active.has(member))
      || draft.publisherIds.some(member => !previousPublishers.includes(member) && !active.has(member))) return false
    if (!setCapabilityMembers(id, draft.memberIds, draft.includePair)) return false
    if (draft.maintainerId !== previousOwner) setCapabilityMaintainer(id, draft.maintainerId)
    if (target.kind === 'employee' && !sameIds(previousConfigurators, draft.configuratorIds)) setEmployeeConfigurators(id, draft.configuratorIds)
    if (!sameIds(previousPublishers, draft.publisherIds)) setCapabilityPublishers(id, draft.publisherIds)
    return true
  }

  function setCapabilityEnabled(id: string, enabled: boolean) {
    const target = findTarget(id)
    if (!isAdmin.value || !target) return false
    if (enabled && platform.organizationResourceIssues(id, 'enable').length) return false
    if (target.kind === 'assistant' || (target.kind === 'resource' && isContentResource(target.item.type))) {
      if (!platform.canDistributeResource(id)) return false
      if (platform.agentResourceSuspended(id) === !enabled) return true
      if (target.kind === 'assistant') target.item.suspended = !enabled
      else if (enabled) {
        target.item.status = target.item.statusBeforeSuspension ?? '可用'
        delete target.item.statusBeforeSuspension
      } else {
        target.item.statusBeforeSuspension = target.item.status
        target.item.status = '停用'
      }
      record(enabled ? '启用资源' : '停用资源', { id, name: target.item.name, type: 'capability' },
        enabled ? '已停用' : '已启用', enabled ? '已启用' : '已停用')
      return true
    }
    if (isEnabled(target) === enabled) return true
    if (enabled && !readyToEnable(target)) return false
    if (enabled && target.kind !== 'workbench' && !currentVersion(target)) target.item.activeVersion = versionsOf(target).at(-1)
    switch (target.kind) {
      case 'employee': target.item.status = enabled ? 'published' : 'paused'; break
      case 'workbench': target.item.status = enabled ? 'active' : 'disabled'; break
      case 'resource': target.item.status = enabled ? '可用' : '停用'; break
    }
    record(enabled ? '启用能力' : '停用能力', { id: target.item.id, name: target.item.name, type: 'capability' }, enabled ? '未启用' : '已启用', enabled ? '已启用' : '已停用')
    return true
  }

  function createOrganizationResource(draft: Pick<Resource, 'name' | 'description' | 'type'>) {
    const name = draft.name.trim()
    const description = draft.description.trim()
    if (!isAdmin.value || !name || name.length > 60 || description.length > 400
      || !adminCatalogs['admin-resources'].types.some(type => type === draft.type)) return
    const resource: Resource = {
      id: makeId('resource'), name, description, type: draft.type, scope: 'organization', ownerId: 'org',
      maintainerId: platform.currentUser.id, status: isContentResource(draft.type) ? '可用' : '停用', allowedUserIds: [], availableVersions: [],
      ...(draft.type === '模型' || draft.type === 'MCP' ? { connectionId: null } : {}),
    }
    platform.resources.push(resource)
    record('新增组织资源', { id: resource.id, name, type: 'capability' }, '无', isContentResource(draft.type) ? draft.type : `${draft.type} · 待发布`)
    return resource.id
  }

  function organizationKnowledgeLibrary(id?: string) {
    return platform.resources.find(item => item.id === id && item.type === '知识' && item.scope === 'organization')
  }

  function editableKnowledgeLibrary(id: string, via: 'admin' | 'portal') {
    if (via === 'admin') return canVisitAdmin('admin-knowledge') ? organizationKnowledgeLibrary(id) : undefined
    if (!platform.resourceAccess(id).canEdit) return
    return platform.resources.find(item => item.id === id && item.type === '知识')
  }

  function saveKnowledgeLibrary(draft: KnowledgeLibraryDraft, id?: string, via: 'admin' | 'portal' = 'admin') {
    const existing = id ? editableKnowledgeLibrary(id, via) : undefined
    const name = draft.name.trim()
    const description = draft.description.trim()
    if (id ? !existing : via !== 'admin' || !isAdmin.value) return
    if (!name || name.length > 60 || description.length > 400
      || platform.resources.some(item => item.id !== id && item.type === '知识' && item.name === name
        && (existing && existing.scope !== 'organization'
          ? item.scope !== 'organization' && item.ownerId === existing.ownerId : item.scope === 'organization'))) return
    const normalize = (doc: KnowledgeDocument) => ({ title: doc.title.trim(), text: doc.text.trim(), meta: doc.meta?.trim() || undefined,
      paragraphs: doc.paragraphs?.map(part => ({ heading: part.heading.trim(), body: part.body.trim() })) })
    const documents = draft.documents.map(normalize)
    if (documents.some(doc => !doc.title || !doc.text || doc.paragraphs?.some(part => !part.heading || !part.body))
      || new Set(documents.map(doc => doc.title)).size !== documents.length) return
    const target = existing ?? { id: makeId('knowledge'), name, description, type: '知识' as const,
      scope: 'organization' as const, ownerId: 'org', status: '可用' as const, allowedUserIds: [], grants: [] } satisfies Resource
    const before = existing ? `${existing.name} · ${knowledgeDocumentsFor(existing).length} 份资料` : '无'
    Object.assign(target, { name, description, knowledgeDocuments: documents })
    if (!existing) platform.resources.push(target)
    record(existing ? '保存知识库' : '新建知识库', { id: target.id, name, type: 'capability' }, before, `${name} · ${documents.length} 份资料`)
    return target.id
  }

  function publishCapability(id: string) {
    const target = findTarget(id)
    if (!target || !canPublishCapability(id)) return false
    const versions = versionsOf(target)
    const next = versions.length ? `1.${versions.length}.0` : '1.0.0'
    captureBaseline(target)
    if (target.kind === 'assistant' || target.kind === 'employee') captureCapabilityVersion(target.item, next)
    if (target.kind === 'resource') {
      target.item.versionSnapshots ??= {}
      target.item.versionSnapshots[next] = { name: target.item.name, description: target.item.description, instructions: '', resourceIds: [...(target.item.dependencyIds ?? [])] }
    }
    target.item.releases ??= []
    target.item.releases.push({ version: next, at: nowIso(), actor: platform.currentUser.name, notes: '发布已保存的配置' })
    target.item.activeVersion = currentVersion(target)
    target.item.availableVersions = [...versions, next]
    record('发布稳定版本', { id: target.item.id, name: target.item.name, type: 'capability' }, versions.at(-1) ?? '尚无稳定版本', next)
    return true
  }

  function setCapabilityVersion(id: string, version: string) {
    const target = findTarget(id)
    if (!isAdmin.value || !target || target.kind === 'workbench' || !versionsOf(target).includes(version)) return false
    const previous = currentVersion(target)
    if (version !== previous) {
      captureBaseline(target)
      const snapshot = target.item.versionSnapshots?.[version]
      if (isEnabled(target) && dependencyIssues(id, nodes.value.map(item => item.id === id && snapshot ? { ...item, dependencies: snapshot.resourceIds } : item), connections.value, plugins.value).length) return false
      target.item.activeVersion = version
      record('切换版本', { id: target.item.id, name: target.item.name, type: 'capability' }, previous ?? '未生效', version)
    }
    return true
  }

  function setCapabilityConnection(id: string, connectionId: string) {
    const target = findTarget(id)
    const selected = connections.value.find(connection => connection.id === connectionId)
    if (!isAdmin.value || !target || !connectionType(target)
      || (connectionId && (!selected || selected.type !== connectionType(target)))) return false
    const previousId = capabilityConnectionId(target.item)
    if ((previousId ?? '') === connectionId) return true
    target.item.connectionId = connectionId || null
    const previous = connections.value.find(connection => connection.id === previousId)
    record('调整接入', { id: target.item.id, name: target.item.name, type: 'capability' }, previous?.name ?? '未绑定', selected?.name ?? '未绑定')
    return true
  }

  function saveConnection(draft: ConnectionDraft, id?: string) {
    return !!saveConnectionRecord(draft, id)
  }

  function canConfigureConnection(type: AdminConnection['type']) {
    if (type === '模型') return canVisitAdmin('admin-models')
    if (type === 'MCP') return canVisitAdmin('admin-mcp')
    return isAdmin.value
  }

  function saveConnectionRecord(draft: ConnectionDraft, id?: string,
    initial?: Pick<AdminConnection, 'status' | 'checks' | 'lastCheckedAt' | 'lastError' | 'mcpImportMode'>) {
    const name = draft.name.trim()
    const current = connections.value.find(connection => connection.id === id)
    const description = draft.type === 'MCP' ? draft.description?.trim() ?? current?.description : undefined
    const mcpConfig = draft.type === 'MCP' ? (draft.mcpConfig ? savedMcpConfig(draft.mcpConfig, makeId) : current?.mcpConfig) : undefined
    const endpoint = mcpConfig?.transport === 'stdio' ? '' : draft.endpoint.trim()
    if (!canConfigureConnection(draft.type) || (!isAdmin.value && (current ? current.type !== draft.type : draft.type !== '模型'))
      || !name || connectionTargetIssue(endpoint, mcpConfig) || (id && !current)
      || !['模型', 'MCP', '业务 API', '业务系统', '企业消息'].includes(draft.type)
      || connections.value.some(connection => connection.id !== id && connection.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return false
    const currentMode = current?.credentialMode ?? (draft.type === 'MCP' ? 'none' : 'environment')
    const mode = mcpConfig?.transport === 'stdio' ? 'none' : draft.credentialMode ?? currentMode
    if (mode === 'oauth' ? draft.type !== 'MCP' : !['environment', 'organization', 'member', 'none'].includes(mode)) return false
    if (mode === 'member' && draft.credentialValue && !platform.users.some(member => member.id === draft.credentialMemberId && member.status !== 'disabled')) return false
    const modelProvider = draft.type === '模型' ? draft.modelProvider ?? current?.modelProvider : undefined
    const modelProtocol = draft.type === '模型' ? draft.modelProtocol ?? current?.modelProtocol : undefined
    if ((modelProvider && !validModelProvider(modelProvider)) || (modelProtocol && !validModelProtocol(modelProtocol))) return false
    if (current) {
      if (current.type !== draft.type && (current.deployment || targets.value.some(({ item }) => capabilityConnectionId(item) === current.id))) return false
      const previous = `${current.name} · ${current.type} · ${current.endpoint} · 凭据方式 ${currentMode}`
      const connectionChanged = current.type !== draft.type || current.endpoint !== endpoint
        || !sameMcpConfig(current.mcpConfig, mcpConfig)
        || (current.modelProvider ?? 'openai-compatible') !== (modelProvider ?? 'openai-compatible')
        || (current.modelProtocol ?? 'openai-chat') !== (modelProtocol ?? 'openai-chat')
      const credentialChanged = currentMode !== mode || !!draft.credentialValue?.trim()
      if (current.type !== draft.type || current.endpoint !== endpoint) delete current.businessApiOperations
      if (connectionChanged || credentialChanged) {
        delete current.statusBeforeSuspension
        current.lastCheckedAt = undefined
        current.lastError = undefined
        if (current.status !== '已停用') current.status = '待检测'
        for (const model of platform.resources) {
          if (model.type !== '模型' || model.scope !== 'organization' || model.modelChecked === undefined
            || capabilityConnectionId(model) !== current.id) continue
          model.modelChecked = false
          if (model.status !== '停用') model.status = '未连接'
        }
      }
      if (current.type !== draft.type || current.endpoint !== endpoint || currentMode !== mode) {
        delete current.memberAccounts
        delete current.memberCredentialRefs
      }
      if (draft.type === 'MCP' && current.endpoint !== endpoint) {
        delete current.credentialRef
      }
      Object.assign(current, { name, description, type: draft.type, endpoint, modelProvider, modelProtocol, mcpConfig })
      applyCredential(current, draft, mode)
      record('更新连接', { id: current.id, name, type: 'connection' }, previous, `${name} · ${draft.type} · ${endpoint} · 凭据方式 ${mode}${credentialChanged ? ' · 凭据配置已更新' : ''}`)
      return current
    }
    const connection: AdminConnection = { id: makeId('connection'), name, description, type: draft.type, endpoint, status: '待检测', modelProvider, modelProtocol, mcpConfig, ...initial }
    applyCredential(connection, draft, mode)
    platform.organizationConnections.push(connection)
    record('新增连接', { id: connection.id, name, type: 'connection' }, '无', [draft.type, mcpConfig?.transport === 'stdio' ? '本地命令' : endpoint].filter(Boolean).join(' · '))
    return connection
  }

  function importMcpConnection(draft: McpImportDraft, enabled: boolean, tested: boolean) {
    if (!isAdmin.value) return false
    const initial = mcpImportConnectionState(draft, enabled, tested)
    if (!initial) return false
    const name = uniqueMcpName(draft.name, connections.value.map(item => item.name))
    const saved = saveConnectionRecord({ ...draft, type: 'MCP', name, credentialValue: mcpImportCredential(draft) }, undefined, initial)
    if (saved && hasMcpGrant(draft)) saved.credentialRef = makeId('demo-organization-oauth')
    return saved
  }

  function updateMcpConnection(id: string, draft: McpEditDraft, tested = false) {
    const current = connections.value.find(item => item.id === id && item.type === 'MCP')
    if (!current || !canConfigureConnection('MCP') || mcpImportIssue(draft, current)
      || (draft.credentialValue?.trim() && !mcpImportCredential(draft))) return false
    const changed = mcpConnectionChanged(current, draft) || draft.oauthGranted
    const check = changed || tested || current.lastError ? simulateMcpConnectionTest(draft, current) : undefined
    if (current.status === '正常' && check?.status === '异常') return false
    const grant = hasMcpGrant(draft, current)
    const saved = saveConnectionRecord({ ...draft, type: 'MCP' }, id)
    if (!saved) return false
    if (draft.credentialMode === 'oauth') {
      if (!grant) delete saved.credentialRef
      else if (draft.oauthGranted) saved.credentialRef = makeId('demo-organization-oauth')
    }
    if (check) recordMcpCheck(saved, check)
    return true
  }

  function recordMcpCheck(connection: AdminConnection, check: McpCheck) {
    const previous = connection.status
    delete connection.statusBeforeSuspension
    Object.assign(connection, mcpCheckState(check, previous === '已停用'))
    connection.checks ??= []
    connection.checks.unshift(check)
    record('检测连接', { id: connection.id, name: connection.name, type: 'connection' }, previous, check.message)
  }

  function applyCredential(connection: AdminConnection, draft: ConnectionDraft, mode: NonNullable<AdminConnection['credentialMode']>) {
    if (connection.credentialMode !== mode) { delete connection.credentialRef; delete connection.memberCredentialRefs }
    connection.credentialMode = mode
    // Only a synthetic reference is retained. The prototype never persists the input value.
    if (draft.credentialValue?.trim() && mode === 'organization') connection.credentialRef = makeId('demo-credential')
    if (draft.credentialValue?.trim() && mode === 'member' && draft.credentialMemberId) {
      connection.memberCredentialRefs ??= {}
      connection.memberCredentialRefs[draft.credentialMemberId] = makeId('demo-member-credential')
    }
  }

  function testConnection(id: string, simulateFailure = false) {
    const connection = connections.value.find(item => item.id === id)
    if (!connection || !canConfigureConnection(connection.type) || (connection.status === '已停用' && !connection.mcpConfig)
      || connectionTargetIssue(connection.endpoint, connection.mcpConfig)) return false
    if (connection.deployment && platform.organizationResourceIssues(id, connection.type === 'MCP' ? 'enable' : 'connect').length) return false
    if (connection.type === 'MCP' && !simulateFailure) {
      recordMcpCheck(connection, storedMcpTest(connection, true))
      return true
    }
    const previous = connection.status
    const missing = connection.credentialMode === 'organization' && !connection.credentialRef
    connection.lastCheckedAt = nowIso()
    const status = simulateFailure || missing ? '异常' : '正常'
    delete connection.statusBeforeSuspension
    if (previous !== '已停用') connection.status = status
    connection.lastError = missing ? '组织凭据缺失，请配置组织凭据后重新检测。' : simulateFailure ? '连接超时，请检查地址与服务后重新检测。' : undefined
    connection.checks ??= []
    connection.checks.unshift({ at: connection.lastCheckedAt, status, message: connection.lastError ?? (connection.credentialMode === 'member' ? '服务连通；实际调用须单独核对成员凭据。' : '连通检测通过。') })
    record('检测连接', { id: connection.id, name: connection.name, type: 'connection' }, previous, status + (connection.lastError ? ' · ' + connection.lastError : ''))
    return true
  }

  function setConnectionEnabled(id: string, enabled: boolean) {
    const connection = connections.value.find(item => item.id === id)
    if (!isAdmin.value || !connection) return false
    if (enabled && connection.deployment && platform.organizationResourceIssues(id, 'enable').length) return false
    const previous = connection.status
    if (enabled === (previous !== '已停用')) return true
    if (enabled && connection.mcpConfig && connection.lastError) return false
    if (!enabled && previous !== '已停用') {
      if (connection.type !== '模型') connection.statusBeforeSuspension = previous
      connection.status = '已停用'
    } else {
      connection.status = connection.statusBeforeSuspension ?? (connection.mcpConfig && connection.lastCheckedAt ? '正常' : '待检测')
      delete connection.statusBeforeSuspension
    }
    record(enabled ? '启用连接' : '停用连接', { id: connection.id, name: connection.name, type: 'connection' }, previous, connection.status)
    return true
  }

  function memberSummary(member: User) {
    return [
      member.name, member.loginName, departmentPath(member.departmentId) ?? member.department, member.title, managementRoleFor(member)?.name ?? organizationRoleLabels[member.role],
      member.status === 'disabled' ? '已停用' : '正常',
    ].filter(Boolean).join(' · ')
  }

  function departmentSummary(department: OrganizationDepartment) {
    return [departmentPath(department.id) ?? department.name, memberLabel(department.leaderId ? [department.leaderId] : [])].join(' · ')
  }

  function insertDepartments(items: OrganizationDepartment[], action: string) {
    // 先写入整批部门，再按完整路径记录变更，避免逐行重建路径。
    departments.value.push(...items)
    for (const department of items) {
      record(action, { id: department.id, name: department.name, type: 'department' }, '无', departmentSummary(department))
    }
  }

  function departmentNameConflict(draft: DepartmentDraft, id?: string) {
    const name = draft.name.trim()
    const parentId = draft.parentId || undefined
    const duplicate = departments.value.some(item =>
      item.id !== id && (item.parentId || undefined) === parentId && item.name === name)
    if (!duplicate) return ''
    return parentId ? '该上级部门下已存在同名部门' : '已存在同名的顶级部门'
  }

  function saveDepartment(draft: DepartmentDraft, id?: string) {
    const name = draft.name.trim()
    const current = departments.value.find(department => department.id === id)
    const parent = departments.value.find(department => department.id === draft.parentId)
    if ((id === 'department-hq' && draft.parentId) || !canManageUsers.value || !name || name.length > 50 || /[\\/]/.test(name) || (id && !current) || (draft.parentId && !parent)
      || departmentNameConflict(draft, id)) return false
    for (let ancestor = parent; ancestor; ancestor = departments.value.find(department => department.id === ancestor?.parentId)) {
      if (ancestor.id === id) return false
    }
    if (draft.leaderId && (!id || !platform.users.some(member =>
      member.id === draft.leaderId && member.departmentId === id && member.status !== 'disabled'))) return false
    const fields = { name, parentId: parent?.id, leaderId: draft.leaderId || undefined }
    if (current) {
      const before = departmentSummary(current)
      const moved = current.parentId !== fields.parentId
      Object.assign(current, fields)
      for (const member of platform.users.filter(member => member.departmentId === id)) member.department = name
      const after = departmentSummary(current)
      if (before !== after) record(moved ? '移动部门' : '更新部门', { id: current.id, name, type: 'department' }, before, after)
      return current.id
    }
    const department = { ...fields, id: makeId('department') }
    insertDepartments([department], '新增部门')
    return department.id
  }

  function departmentDeletionIssue(id: string) {
    const department = departments.value.find(item => item.id === id)
    if (!canManageUsers.value || !department) return '部门不存在或无权删除。'
    if (id === 'department-hq') return '企业根部门不可删除。'
    if (departments.value.some(item => item.parentId === id)) return '请先移走或删除下级部门。'
    if (platform.users.some(user => user.departmentId === id)) return '部门仍有用户，请先调整所属部门（含已停用用户）。'
    const grants = [
      ...platform.assistants, ...platform.resources, ...platform.workbenches,
      ...platform.organizationConnections, ...platform.personalMcpConnections,
    ].map(item => item.grants).concat(Object.values(platform.organizationExtensionGrants))
    if (grants.some(items => items?.some(grant => grant.subject === 'department' && grant.id === id))) {
      return '该部门仍有关联的资源授权，请先解除授权。'
    }
    return ''
  }

  function deleteDepartment(id: string) {
    if (departmentDeletionIssue(id)) return false
    const index = departments.value.findIndex(item => item.id === id)
    const department = departments.value[index]!
    const before = departmentSummary(department)
    departments.value.splice(index, 1)
    record('删除部门', { id, name: department.name, type: 'department' }, before, '已删除')
    return true
  }

  function normalizeMemberProfile(fields: MemberProfileDraft, id?: string) {
    const name = fields.name.trim()
    const loginName = fields.loginName?.trim() || undefined
    const email = fields.email?.trim() || undefined
    const mobile = fields.mobile?.trim() || undefined
    const status = fields.status ?? 'active'
    if (!name || name.length > 50 || !['active', 'disabled'].includes(status)
      || (loginName && (loginName.length > 40 || /\s/.test(loginName) || platform.users.some(user => user.id !== id
        && (user.loginName ?? user.id).toLowerCase() === loginName.toLowerCase())))
      || (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
      || (mobile && (mobile.length > 24 || !/^\+?[\d() -]+$/.test(mobile)))) return
    return { name, loginName, email, mobile, status, initials: Array.from(name)[0]! }
  }

  function saveMemberRoleAssignment(memberId: string, role: OrganizationRole) {
    const managementIds = new Set(roles.value.filter(item => item.kind === 'management').map(item => item.id))
    platform.organizationRoleAssignments = platform.organizationRoleAssignments.filter(item => item.memberId !== memberId || !managementIds.has(item.roleId))
    if (!role.builtin) platform.organizationRoleAssignments.push({ memberId, roleId: role.id, capabilityIds: [], version: role.version })
  }

  function prepareNewMember(fields: NewMemberDraft, availableDepartments: readonly OrganizationDepartment[] = departments.value) {
    const profile = normalizeMemberProfile({ ...fields, status: 'active' })
    const department = availableDepartments.find(item => item.id === fields.departmentId)
    const role = selectableUserRoles.value.find(item => item.id === fields.roleId)
    const groupIds = [...new Set(fields.groupIds ?? [])]
    const groups = userGroups.value.filter(group => groupIds.includes(group.id))
    if (!canManageUsers.value || !profile?.loginName || !department || !role?.systemRole || groups.length !== groupIds.length) return
    return { profile, department, role, groupIds, groups }
  }

  function insertMember(prepared: NonNullable<ReturnType<typeof prepareNewMember>>, action: string) {
    const { profile, department, role, groupIds, groups } = prepared
    const member: User = {
      ...profile, role: role.systemRole!, roleAssignedAt: nowIso(), id: makeId('member'), department: department.name, departmentId: department.id, title: '',
    }
    platform.users.push(member)
    platform.organizationDirectGrants[member.id] = []
    if (!role.builtin) saveMemberRoleAssignment(member.id, role)
    for (const group of groups) {
      const before = groupSummary(group)
      group.memberIds.push(member.id)
      record('更新用户分组', { id: group.id, name: group.name, type: 'group' }, before, groupSummary(group), [member.id, ...group.capabilityIds])
    }
    record(action, { id: member.id, name: member.name, type: 'member' }, '无', memberSummary(member), [role.id, ...groupIds])
    return member.id
  }

  function createMember({ password, ...fields }: NewMemberDraft & { password: string }) {
    if (passwordIssue(password)) return
    const prepared = prepareNewMember(fields)
    return prepared && insertMember(prepared, '新增用户')
  }

  function previewOrganizationImport(kind: OrganizationImportKind, sheet: readonly ImportSheetRow[]): OrganizationImportPlan {
    if (kind === 'department' && canManageUsers.value) return planDepartmentImport(sheet, departments.value)
    if (kind !== 'user' || !canImportUsers.value) throw new Error('当前账号无权执行本次导入。')
    return planUserImport(sheet, {
      departments: departments.value, users: platform.users, canCreateInDepartment: () => canManageUsers.value,
      validateProfile: profile => !!normalizeMemberProfile(profile),
    })
  }

  function importOrganization(sheet: readonly ImportSheetRow[], reviewed: OrganizationImportPlan) {
    const plan = previewOrganizationImport(reviewed.kind, sheet)
    if (!plan.entries.length || plan.rows.some(row => row.action === 'error') || JSON.stringify(plan) !== JSON.stringify(reviewed)) return

    const pending = plan.kind === 'department' ? plan.entries : plan.newDepartments
    const ids = new Map(pending.map(entry => [entry.path, makeId('department')]))
    const newDepartments = pending.map(entry => ({
      id: ids.get(entry.path)!, name: entry.name, parentId: entry.parentId ?? ids.get(entry.parentPath),
    }))
    if (newDepartments.some(department => !department.parentId)) return

    // 先用本批完整的部门树校验所有用户，避免导入失败时留下空部门。
    const members: NonNullable<ReturnType<typeof prepareNewMember>>[] = []
    if (plan.kind === 'user') {
      const role = ordinaryMemberRole.value
      if (!role) return
      const available = [...departments.value, ...newDepartments]
      for (const { departmentPath, departmentId, ...profile } of plan.entries) {
        const target = departmentId ?? ids.get(departmentPath)
        if (!target) return
        const member = prepareNewMember({ ...profile, departmentId: target, roleId: role.id }, available)
        if (!member) return
        members.push(member)
      }
    }
    insertDepartments(newDepartments, plan.kind === 'user' ? '导入用户时创建部门' : '导入部门')
    for (const member of members) insertMember(member, '导入用户')
    return plan.entries.length
  }

  function updateMember(id: string, fields: MemberEditDraft) {
    const member = platform.users.find(user => user.id === id)
    if (!member || !canManageMember(member) || (fields.loginName !== undefined && fields.loginName !== member.loginName)
      || (fields.status !== undefined && fields.status !== (member.status ?? 'active'))) return false
    const profile = normalizeMemberProfile({ ...fields, loginName: member.loginName, status: member.status }, id)
    const department = departments.value.find(item => item.id === (fields.departmentId ?? member.departmentId))
    const previousRole = managementRoleFor(member)
    const role = previousRole?.id === fields.roleId ? previousRole : selectableUserRoles.value.find(item => item.id === fields.roleId)
    if (!profile || !department || !role?.systemRole || !previousRole) return false
    const roleChanged = role.id !== previousRole.id
    if (roleChanged && (!canEditMemberRole(member) || !role.enabled)) return false
    const desired = fields.groupIds && new Set(fields.groupIds)
    if (desired?.size && [...desired].some(key => !userGroups.value.some(group => group.id === key))) return false
    const changed = desired ? userGroups.value.filter(group => group.memberIds.includes(id) !== desired.has(group.id)) : []
    if (member.status === 'disabled' && changed.some(group => desired?.has(group.id))) return false

    const before = memberSummary(member)
    const updatedContact = member.email !== profile.email || member.mobile !== profile.mobile
    if (member.departmentId !== department.id) clearDepartmentLeader(member)
    Object.assign(member, profile, { department: department.name, departmentId: department.id })
    const after = memberSummary(member)
    if (before !== after || updatedContact) record('更新用户', { id, name: member.name, type: 'member' }, before, updatedContact ? after + ' · 联系方式已更新' : after)
    if (roleChanged) {
      member.role = role.systemRole
      member.roleAssignedAt = nowIso()
      saveMemberRoleAssignment(id, role)
      record('更新用户角色', { id, name: member.name, type: 'member' }, previousRole.name, role.name, [previousRole.id, role.id])
    }
    for (const group of changed) {
      const previous = groupSummary(group)
      group.memberIds = desired!.has(group.id) ? [...group.memberIds, id] : group.memberIds.filter(key => key !== id)
      record('更新用户分组', { id: group.id, name: group.name, type: 'group' }, previous, groupSummary(group), [id, ...group.capabilityIds])
    }
    return true
  }

  function setMemberEnabled(id: string, enabled: boolean) {
    const member = platform.users.find(user => user.id === id)
    if (!member || !canManageMember(member) || id === platform.currentUser.id || enabled === (member.status !== 'disabled')) return false
    if (!enabled) clearDepartmentLeader(member)
    member.status = enabled ? 'active' : 'disabled'
    record(enabled ? '启用账号' : '停用账号', { id, name: member.name, type: 'member' },
      enabled ? '已停用' : '已启用', enabled ? '已启用' : '已停用')
    return true
  }

  function removeMemberAccess(id: string) {
    function removeId(ids?: string[]) {
      const index = ids?.indexOf(id) ?? -1
      if (index >= 0) ids?.splice(index, 1)
    }

    // 保留部门、分组和全员授权，只清除该账号的单独授权与例外。
    function removeGrants(grants?: ResourceGrant[]) {
      if (!grants) return
      for (let i = grants.length - 1; i >= 0; i--) {
        const grant = grants[i]!
        if (grant.subject === 'member' && grant.id === id) grants.splice(i, 1)
        else {
          const members = memberGrantPolicy(grant)?.members
          const index = members?.findIndex(item => item.id === id) ?? -1
          if (index >= 0) members?.splice(index, 1)
        }
      }
    }

    platform.organizationRoleAssignments = platform.organizationRoleAssignments.filter(item => item.memberId !== id)
    for (const group of platform.organizationGroups) removeId(group.memberIds)
    delete platform.organizationDirectGrants[id]
    for (const item of [...platform.assistants, ...platform.resources, ...platform.workbenches, ...platform.employees]) {
      removeId(item.allowedUserIds)
      removeId(item.publisherIds)
      if ('editorIds' in item) removeId(item.editorIds)
      if ('configuratorIds' in item) removeId(item.configuratorIds)
      if (item.maintainerId === id) delete item.maintainerId
      removeGrants(item.grants)
    }
    for (const assistant of platform.assistants) {
      removeId(assistant.dismissedMemberIds)
      delete assistant.grantActors?.['member:' + id]
    }
    for (const connection of [...platform.organizationConnections, ...platform.personalMcpConnections]) {
      delete connection.memberCredentialRefs?.[id]
      if ('memberAccounts' in connection) delete connection.memberAccounts?.[id]
      removeGrants(connection.grants)
    }
    for (const grants of Object.values(platform.organizationExtensionGrants)) removeGrants(grants)
  }

  function deleteMember(id: string, confirmedName: string) {
    const index = platform.users.findIndex(user => user.id === id)
    const member = platform.users[index]
    if (!member || !confirmedName || confirmedName !== member.name || !canDeleteMember(member)) return false
    clearDepartmentLeader(member)
    removeMemberAccess(id)
    platform.users.splice(index, 1)
    platform.purgeDeletedMemberData(id)
    record('删除用户', { id, name: member.name, type: 'member' }, member.loginName || id, '账号、个人资源和历史记录已删除')
    return true
  }

  function resetMemberPassword(id: string, password: string, confirmation: string) {
    const member = platform.users.find(user => user.id === id)
    if (!member || !canManageMember(member) || passwordResetIssue(password, confirmation)) return false
    // 重置只校验本次输入，不保存密码，也不改变登录页使用的演示凭据。
    record('重置密码', { id, name: member.name, type: 'member' }, '—', '密码已重置')
    return true
  }

  function clearDepartmentLeader(member: User) {
    const department = departments.value.find(item => item.id === member.departmentId && item.leaderId === member.id)
    if (!department) return
    const before = departmentSummary(department)
    delete department.leaderId
    record('调整部门负责人', { id: department.id, name: department.name, type: 'department' }, before, departmentSummary(department))
  }

  const managedExtensionCategories = computed(() => extensionCategories.filter(category =>
    hasManagementPermission(platform.currentUser, category.permission)))
  const adminHome = computed(() => {
    if (canManageUsers.value) return '/admin/members'
    if (canManageRoles.value) return '/admin/roles'
    if (canManageGroups.value) return '/admin/groups'
    if (canManagePlatform.value) return '/admin/plugins'
    if (platform.canManageAssets) return '/admin/business-assets'
    const menu = resourceMenus.find(item => canVisitAdmin(item.route))
    if (menu) return '/admin/' + menu.route.slice('admin-'.length)
    if (accessibleDirectories.value[0]) return accessibleDirectories.value[0].path
    if (canVisitAdmin('admin-changes')) return '/admin/changes'
    return portalHome.value
  })
  function canVisitAdmin(name: string, directoryId?: string): boolean {
    if (name === 'admin-appearance') return isAdmin.value
    if (name === 'admin-extensions') return managedExtensionCategories.value.length > 0
    if (name === 'admin-agent-directory') return accessibleDirectories.value.some(item => item.id !== 'knowledge' && item.extensionId === directoryId)
    if (name === 'admin-knowledge') return hasManagementPermission(platform.currentUser, 'knowledge')
    if (name === 'admin-business-assets') return platform.canManageAssets
    if (name === 'admin-asset-requests') return resourceApplicationsEnabled && isAdmin.value
    if (name === 'admin-member-resources') return canViewCapabilities.value && canManageUsers.value
    if (name === 'admin-connections') return false
    if (isAdminRunRoute(name)) return adminRunsVisible && canViewRuns.value
      && (name !== 'admin-scenario-runs' || adminScenarioRunsVisible)
    if (isAdmin.value) return true
    if (name === 'admin-members' || name === 'admin-departments') return canManageUsers.value
    if (name === 'admin-roles') return canManageRoles.value
    if (name === 'admin-groups') return canManageGroups.value
    if (name === 'admin-plugins') return canManagePlatform.value
    if (name === 'admin-changes') return canViewRuns.value || canManagePlatform.value
    const menu = resourceMenus.find(item => item.route === name)
    return !!menu && hasManagementPermission(platform.currentUser, menu.id)
  }

  function canInspectResource(type: string) {
    if (type === '扩展') return canManageUsers.value && managedExtensionCategories.value.length > 0
    const menu = resourceMenus.find(item => item.name === pluginTypeLabel(type))
    return !!menu && canManageUsers.value && hasManagementPermission(platform.currentUser, menu.id)
  }

  function organizationAssistantReferences(id: string, connector = false) {
    if (!canVisitAdmin('admin-assistants')) return []
    return platform.assistants.filter(item => item.scope === 'organization'
      && item.resourceIds.some(key => (connector ? platform.canonicalBindingId(key) : key) === id))
      .map(item => ({ id: item.id, name: item.name, kind: connector ? '引用此连接器的助理' : '引用此资产的助理',
        to: { name: 'admin-assistant-configuration', params: { id: item.id } } }))
  }

  function resourceMemberFor(id: unknown) {
    if (typeof id === 'string' && canVisitAdmin('admin-member-resources')) {
      return visibleMembers.value.find(member => member.id === id)
    }
  }

  function assistantForResourceMember(assistantId: unknown, memberId: unknown) {
    const member = resourceMemberFor(memberId)
    if (!member || !canInspectResource('助理')) return
    const { owned, shared } = platform.portalAssistantsFor(member.id)
    return [...owned, ...shared].find(item => item.id === assistantId)
  }

  function skillForResourceMember(skillId: unknown, memberId: unknown) {
    const member = resourceMemberFor(memberId)
    if (!member || !canInspectResource('技能')) return
    const item = platform.resources.find(resource => resource.type === '技能' && resource.id === skillId)
    if (!item) return
    if (item.scope !== 'organization' && item.ownerId === member.id) return item
    if (platform.catalogResourcesFor(member.id, '技能').some(resource => resource.id === item.id)) return item
  }
  const visibleChanges = computed(() => changes.value.filter(change => isAdmin.value
    || (canViewRuns.value || canManagePlatform.value) && ['capability', 'connection', 'plugin'].includes(change.targetType ?? '')
    || canManageUsers.value && change.targetType === 'member'
    || canManageGroups.value && change.targetType === 'group'))

  function affectedByPluginIds(id: string) {
    const ids = new Set([id])
    for (const pluginId of ids) for (const item of plugins.value) if (item.dependencyIds.includes(pluginId)) ids.add(item.id)
    const capabilityIds = new Set(plugins.value.filter(item => ids.has(item.id)).flatMap(item => item.capabilityIds))
    for (const item of nodes.value) {
      if (item.deployment?.plugins?.some(dependency => ids.has(dependency.id))) capabilityIds.add(item.id)
    }
    for (const capabilityId of capabilityIds) for (const item of nodes.value) {
      if (item.dependencies.includes(capabilityId) || item.connectionId === capabilityId) capabilityIds.add(item.id)
    }
    return capabilityIds
  }
  function affectedByPlugin(id: string) {
    const ids = affectedByPluginIds(id)
    return capabilities.value.filter(item => ids.has(item.id))
  }
  function affectedByCapability(id: string) {
    const ids = new Set([id])
    for (const dependency of ids) for (const item of capabilities.value) if (item.dependencyIds.includes(dependency)) ids.add(item.id)
    return capabilities.value.filter(item => ids.has(item.id))
  }
  function affectedByConnection(id: string) {
    const ids = new Set(capabilities.value.filter(item => item.connectionId === id).map(item => item.id))
    for (const dependency of ids) for (const item of capabilities.value) if (item.dependencyIds.includes(dependency)) ids.add(item.id)
    return capabilities.value.filter(item => ids.has(item.id))
  }
  function savePlugin(draft: Pick<AdminPlugin, 'name' | 'description' | 'version' | 'dependencyIds' | 'capabilityIds' | 'deliveryType' | 'source'>, pluginId?: string) {
    const current = plugins.value.find(item => item.id === pluginId)
    const name = draft.name.trim()
    const version = draft.version.trim()
    const capabilityIds = [...new Set(draft.capabilityIds)]
    const dependencyIds = [...new Set(draft.dependencyIds)]
    const deliveryType = current?.deliveryType ?? draft.deliveryType
    const featureIds = pluginPackageFeatureIds(platform)
    if (!canManagePlatform.value || current?.packageManifests || !name || !/^\d+\.\d+\.\d+$/.test(version)
      || (pluginId && !current)
      || (current ? current.versions.includes(version) : plugins.value.some(item => item.name === name))
      || (deliveryType === 'Bundle' && !capabilityIds.length)
      || dependencyIds.some(id => id === pluginId || !plugins.value.some(item => item.id === id))
      || capabilityIds.some(id => !featureIds.has(id))) return false
    const manifest = { source: draft.source?.trim() || undefined, dependencyIds, capabilityIds }
    if (current) {
      current.versionManifests = { ...current.versionManifests, [version]: manifest }
      current.versions.push(version)
      current.deliveryType = deliveryType
      record('导入插件版本', { id: current.id, name: current.name, type: 'plugin' }, current.version, version, capabilityIds)
      return true
    }
    const item: AdminPlugin = { ...manifest, id: makeId('plugin'), name, description: draft.description.trim(), version,
      deliveryType, enabled: false, versions: [version], loadStatus: '未加载' }
    plugins.value.push(item)
    record('导入插件', { id: item.id, name: item.name, type: 'plugin' }, '无', version, capabilityIds)
    return true
  }
  function setPluginEnabled(id: string, enabled: boolean, options?: { simulate: boolean }) {
    const item = plugins.value.find(item => item.id === id)
    if (!canManagePlatform.value || !item || item.pendingInstallation) return false
    if (enabled && pluginRequirementIssues(item.packageManifests?.[item.version]?.dependencies ?? item.dependencyIds.map(id => ({ id })),
      plugins.value, new Set([id])).length) return false
    item.enabled = enabled
    item.loadStatus = enabled && options?.simulate ? '已加载' : '未加载'
    item.lastError = undefined
    item.checkedAt = undefined
    record(enabled ? '启用插件' : '停用插件', { id: item.id, name: item.name, type: 'plugin' }, enabled ? '已停用' : '已启用', enabled ? '已启用' : '已停用')
    return true
  }
  function checkPlugin(id: string, simulateFailure = false) {
    const item = plugins.value.find(item => item.id === id)
    if (!canManagePlatform.value || !item?.enabled) return false
    const issues = pluginRequirementIssues(item.packageManifests?.[item.version]?.dependencies ?? item.dependencyIds.map(id => ({ id })),
      plugins.value, new Set([id]))
    item.loadStatus = simulateFailure || issues.length ? '加载失败' : '已加载'
    item.lastError = issues.join('；') || (simulateFailure ? '插件入口加载失败，请核对版本与依赖。' : undefined)
    item.checkedAt = nowIso()
    record('检查插件加载', { id: item.id, name: item.name, type: 'plugin' }, item.version, item.loadStatus + (item.lastError ? ' · ' + item.lastError : ''))
    return true
  }
  function setPluginVersion(id: string, version: string, options?: { simulate: boolean }) {
    const item = plugins.value.find(item => item.id === id)
    if (!canManagePlatform.value || !item?.versions.includes(version) || item.packageManifests) return false
    const previous = item.version
    if (previous === version) return true
    const { source, dependencyIds, capabilityIds } = pluginManifest(item, version)
    const featureIds = pluginPackageFeatureIds(platform)
    if (capabilityIds.some(id => !featureIds.has(id))) return false
    if (options?.simulate && dependencyIds.some(dependency => pluginIssues(dependency, plugins.value, new Set([id])).length)) return false
    const [capabilityId] = capabilityIds
    const authorizedVersion = capabilityId && capabilityIds.length === 1 && item.capabilityIds.includes(capabilityId)
      && platform.bundleAuthorizedMemberIds(capabilityId).length ? item.authorizedVersion ?? previous : undefined
    item.versionManifests = {
      ...item.versionManifests,
      [previous]: { source: item.source, dependencyIds: [...item.dependencyIds], capabilityIds: [...item.capabilityIds] },
    }
    const related = [...new Set([...item.capabilityIds, ...capabilityIds])]
    item.source = source
    item.dependencyIds = [...dependencyIds]
    item.capabilityIds = [...capabilityIds]
    item.previousVersions = [...new Set([...(item.previousVersions ?? []), previous])]
    item.authorizedVersion = authorizedVersion
    item.version = version
    item.loadStatus = item.enabled && options?.simulate ? '已加载' : '未加载'
    item.lastError = undefined
    item.checkedAt = undefined
    record('切换插件版本', { id: item.id, name: item.name, type: 'plugin' }, previous, version, related)
    return true
  }
  function saveWorkbenchConfiguration(id: string, draft: { name: string; description: string; dependencyIds: string[] }) {
    const item = platform.workbenches.find(item => item.id === id)
    if (!item || !canConfigureCapability(id) || !draft.name.trim()
      || draft.dependencyIds.some(dependency => !platform.resources.some(resource => resource.scope === 'organization' && resource.id === dependency))) return false
    if (item.status === 'active' && !sameIds(item.dependencyIds ?? [], draft.dependencyIds)
      && workbenchConfigurationIssues(id, draft.dependencyIds).length) return false
    const summary = (name: string, description: string, ids: string[]) => `${name}；${description}；依赖：${ids.map(id => platform.resources.find(resource => resource.id === id)?.name ?? id).join('、') || '无'}`
    const before = summary(item.name, item.description, item.dependencyIds ?? [])
    item.name = draft.name.trim()
    item.description = draft.description.trim()
    item.dependencyIds = [...new Set(draft.dependencyIds)]
    record('保存工作台配置', { id: item.id, name: item.name, type: 'capability' }, before, summary(item.name, item.description, item.dependencyIds))
    return true
  }

  function workbenchConfigurationIssues(id: string, dependencyIds: string[]) {
    return dependencyIssues(id, nodes.value.map(item => item.id === id
      ? { ...item, dependencies: [...new Set([...dependencyIds, ...item.deployment?.requiredIds ?? []])] } : item), connections.value, plugins.value)
  }

  return {
    adminHome, managedExtensionCategories, canVisitAdmin, organizationAssistantReferences, resourceMemberFor, assistantForResourceMember, skillForResourceMember, canViewRuns, canManagePlatform, canViewCapabilities, visibleChanges, capabilityIssues,
    plugins, affectedByPlugin, affectedByPluginIds, affectedByCapability, affectedByConnection, savePlugin, setPluginEnabled, checkPlugin, setPluginVersion, saveWorkbenchConfiguration, workbenchConfigurationIssues,
    capabilities, connections, changes, myEmployeeMaintenance, appearance, applyAppearance,
    canConfigureCapability, canPublishCapability, employeeResponsibles, prepareCapabilityEdit, setCapabilityPublishers, publishCapability,
    setEmployeeConfigurators, createOrganizationResource, saveKnowledgeLibrary,
    setCapabilityMembers, setCapabilityDiscoverable, setCapabilityPersonnel, setCapabilityPair, setMembersCapabilities, setCapabilityEnabled, setCapabilityVersion, setCapabilityMaintainer,
    setCapabilityConnection, saveConnection, saveConnectionRecord, importMcpConnection, updateMcpConnection, testConnection, setConnectionEnabled, createMember, updateMember,
    departments, departmentPath, visibleDepartments, visibleMembers, isAdmin, canOpenAdmin, canManageMember, canEditMemberRole, canAssignCapability, canEditCapabilityMembers, managementRoleFor, hasManagementPermission,
    saveDepartment, departmentNameConflict, departmentDeletionIssue, deleteDepartment, setMemberEnabled, canDeleteMember, deleteMember, resetMemberPassword,
    canManageUsers, canManageRoles, canManageGroups, canInspectResource, canImportUsers, previewOrganizationImport, importOrganization,
    portalHome, canOpenDevelopment, roleMembers, canEditRole, roleTransferTargets,
    roles, menuGroups, menuIds, accessibleDirectories, selectableUserRoles, memberRoles, grantSources, directCapabilityIds, saveRole, setRoleEnabled, deleteRole,
    userGroups, saveGroup, previewGroupUpdate, canAssignGroups, groupsForCapability, previewCapabilityGroups, setCapabilityGroups,
  }
})
